from __future__ import annotations

import base64
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.ad_account import AdAccount
from app.models.client import Client
from app.models.meta_connection import MetaConnection


class MetaServiceError(Exception):
    pass


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _encode_state(payload: dict[str, Any], secret_key: str) -> str:
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    encoded = base64.urlsafe_b64encode(raw).decode("utf-8").rstrip("=")
    signature = hmac.new(secret_key.encode("utf-8"), raw, hashlib.sha256).hexdigest()
    return f"{encoded}.{signature}"


def _decode_state(state: str, secret_key: str) -> dict[str, Any]:
    try:
        encoded, signature = state.split(".", maxsplit=1)
    except ValueError as exc:
        raise MetaServiceError("El estado de la conexion Meta es invalido.") from exc

    padded = encoded + "=" * (-len(encoded) % 4)
    raw = base64.urlsafe_b64decode(padded.encode("utf-8"))
    expected_signature = hmac.new(secret_key.encode("utf-8"), raw, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(signature, expected_signature):
        raise MetaServiceError("No se pudo validar el estado de la conexion Meta.")

    payload = json.loads(raw.decode("utf-8"))
    expires_at = payload.get("exp")
    if expires_at is None or _utc_now().timestamp() > float(expires_at):
        raise MetaServiceError("La solicitud de conexion Meta ya expiro.")

    return payload


def _meta_graph_url(path: str) -> str:
    settings = get_settings()
    return f"https://graph.facebook.com/{settings.META_GRAPH_API_VERSION}/{path.lstrip('/')}"


def build_meta_oauth_start(client: Client, requested_by: dict[str, Any]) -> dict[str, str]:
    settings = get_settings()

    if not settings.META_APP_ID or not settings.META_REDIRECT_URI:
        raise MetaServiceError(
            "Faltan META_APP_ID o META_REDIRECT_URI en la configuracion del backend."
        )

    state = _encode_state(
        {
            "client_id": client.id,
            "requested_by_sub": requested_by.get("sub"),
            "exp": (_utc_now() + timedelta(minutes=15)).timestamp(),
        },
        settings.APP_SECRET_KEY,
    )

    params = {
        "client_id": settings.META_APP_ID,
        "redirect_uri": settings.META_REDIRECT_URI,
        "state": state,
        "response_type": "code",
    }

    if settings.META_LOGIN_CONFIG_ID:
        params["config_id"] = settings.META_LOGIN_CONFIG_ID
        params["override_default_response_type"] = "true"
    else:
        params["scope"] = ",".join(settings.META_SCOPES)

    authorization_url = (
        f"https://www.facebook.com/{settings.META_GRAPH_API_VERSION}/dialog/oauth?"
        f"{urlencode(params)}"
    )
    return {"authorization_url": authorization_url, "state": state}


def decode_meta_state(state: str) -> dict[str, Any]:
    settings = get_settings()
    return _decode_state(state, settings.APP_SECRET_KEY)


def _request_meta_json(
    method: str,
    url: str,
    *,
    params: dict[str, Any] | None = None,
) -> dict[str, Any]:
    with httpx.Client(timeout=20.0) as client:
        response = client.request(method, url, params=params)

    try:
        payload = response.json()
    except json.JSONDecodeError as exc:
        raise MetaServiceError("Meta respondio con un payload invalido.") from exc

    if response.status_code >= 400 or "error" in payload:
        message = payload.get("error", {}).get("message") or "Meta devolvio un error."
        raise MetaServiceError(message)

    return payload


def exchange_code_for_token(code: str) -> dict[str, Any]:
    settings = get_settings()

    if not settings.META_APP_ID or not settings.META_APP_SECRET or not settings.META_REDIRECT_URI:
        raise MetaServiceError(
            "Faltan META_APP_ID, META_APP_SECRET o META_REDIRECT_URI para completar OAuth."
        )

    return _request_meta_json(
        "GET",
        _meta_graph_url("oauth/access_token"),
        params={
            "client_id": settings.META_APP_ID,
            "client_secret": settings.META_APP_SECRET,
            "redirect_uri": settings.META_REDIRECT_URI,
            "code": code,
        },
    )


def fetch_profile(access_token: str) -> dict[str, Any]:
    return _request_meta_json(
        "GET",
        _meta_graph_url("me"),
        params={
            "fields": "id,name",
            "access_token": access_token,
        },
    )


def fetch_permissions(access_token: str) -> list[str]:
    payload = _request_meta_json(
        "GET",
        _meta_graph_url("me/permissions"),
        params={"access_token": access_token},
    )
    granted = []
    for item in payload.get("data", []):
        if item.get("status") == "granted" and item.get("permission"):
            granted.append(item["permission"])
    return granted


def fetch_ad_accounts(access_token: str) -> list[dict[str, Any]]:
    accounts: list[dict[str, Any]] = []
    next_url: str | None = _meta_graph_url("me/adaccounts")
    params: dict[str, Any] | None = {
        "fields": "id,account_id,name,account_status,currency,timezone_name",
        "limit": 200,
        "access_token": access_token,
    }

    while next_url:
        payload = _request_meta_json("GET", next_url, params=params)
        accounts.extend(payload.get("data", []))
        next_url = payload.get("paging", {}).get("next")
        params = None

    return accounts


def _get_or_create_connection(db: Session, client: Client) -> MetaConnection:
    statement = (
        select(MetaConnection)
        .where(MetaConnection.client_id == client.id)
        .order_by(MetaConnection.updated_at.desc(), MetaConnection.id.desc())
    )
    connection = db.scalars(statement).first()
    if connection:
        return connection

    connection = MetaConnection(client_id=client.id, provider="meta", access_token="")
    db.add(connection)
    return connection


def _sync_ad_accounts(
    db: Session,
    *,
    client: Client,
    connection: MetaConnection,
    payloads: list[dict[str, Any]],
) -> int:
    existing_accounts = {
        account.meta_account_id: account
        for account in db.scalars(
            select(AdAccount).where(AdAccount.client_id == client.id)
        ).all()
    }

    imported = 0
    for item in payloads:
        meta_account_id = str(item.get("account_id") or item.get("id") or "").strip()
        if not meta_account_id:
            continue

        account = existing_accounts.get(meta_account_id)
        if account is None:
            account = AdAccount(
                client_id=client.id,
                meta_account_id=meta_account_id,
                is_selected=True,
            )
            db.add(account)
            imported += 1

        account.meta_connection_id = connection.id
        account.meta_account_ref = item.get("id")
        account.name = item.get("name") or f"Cuenta {meta_account_id}"
        account.currency = item.get("currency")
        account.timezone_name = item.get("timezone_name")
        account.account_status = str(item.get("account_status")) if item.get("account_status") is not None else None
        account.raw_payload = item

    return imported


def connect_client_with_meta(
    db: Session,
    *,
    client: Client,
    access_token: str,
    requested_by: dict[str, Any],
    token_payload: dict[str, Any] | None = None,
) -> tuple[MetaConnection, int]:
    profile = fetch_profile(access_token)
    permissions = fetch_permissions(access_token)
    ad_accounts = fetch_ad_accounts(access_token)

    connection = _get_or_create_connection(db, client)
    connection.status = "connected"
    connection.meta_user_id = str(profile.get("id") or "")
    connection.meta_user_name = profile.get("name")
    connection.access_token = access_token
    connection.token_type = token_payload.get("token_type") if token_payload else None
    connection.permissions = permissions
    connection.last_synced_at = _utc_now()
    connection.created_by_sub = requested_by.get("sub")
    connection.created_by_email = requested_by.get("email")

    expires_in = token_payload.get("expires_in") if token_payload else None
    if isinstance(expires_in, int):
        connection.expires_at = _utc_now() + timedelta(seconds=expires_in)

    db.flush()
    imported_accounts = _sync_ad_accounts(
        db,
        client=client,
        connection=connection,
        payloads=ad_accounts,
    )

    client.last_sync_at = _utc_now()
    client.channels = sorted({*client.channels, "Meta Ads"})

    db.commit()
    db.refresh(connection)
    return connection, imported_accounts
