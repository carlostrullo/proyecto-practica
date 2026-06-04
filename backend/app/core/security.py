from functools import lru_cache
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import InvalidTokenError, PyJWKClientError

from app.core.config import get_settings


bearer_scheme = HTTPBearer(auto_error=False)


@lru_cache
def get_jwk_client() -> PyJWKClient:
    settings = get_settings()
    return PyJWKClient(settings.keycloak_jwks_url)


def decode_keycloak_token(token: str) -> dict[str, Any]:
    settings = get_settings()

    if settings.AUTH_PROVIDER.lower() != "keycloak":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Keycloak auth is not enabled in this environment",
        )

    try:
        signing_key = get_jwk_client().get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=(
                settings.KEYCLOAK_FRONTEND_CLIENT_ID
                if settings.KEYCLOAK_VERIFY_AUDIENCE
                else None
            ),
            issuer=settings.KEYCLOAK_REALM_ISSUER or settings.keycloak_public_realm_url,
            options={"verify_aud": settings.KEYCLOAK_VERIFY_AUDIENCE},
        )
    except (PyJWKClientError, InvalidTokenError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate the access token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    authorized_party = payload.get("azp")
    if authorized_party and authorized_party != settings.KEYCLOAK_FRONTEND_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The access token was issued for a different client",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return payload


def get_current_user_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, Any]:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unsupported authentication scheme",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return decode_keycloak_token(credentials.credentials)
