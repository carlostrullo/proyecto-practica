from typing import Any

from fastapi import APIRouter, Depends

from app.core.security import get_current_user_claims
from app.schemas.auth import AuthenticatedUser


router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=AuthenticatedUser)
def read_current_user(
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> AuthenticatedUser:
    realm_access = claims.get("realm_access") or {}
    roles = realm_access.get("roles") or []

    return AuthenticatedUser(
        sub=claims["sub"],
        email=claims.get("email"),
        username=claims.get("preferred_username"),
        full_name=claims.get("name"),
        roles=roles,
    )
