from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.security import get_current_user_claims
from app.models.ad_account import AdAccount
from app.models.client import Client
from app.schemas.meta import (
    AdAccountRead,
    AdAccountSelectionUpdate,
    MetaClientOverview,
    MetaConnectResult,
    MetaConnectionRead,
    MetaManualConnectRequest,
    MetaOAuthStartResponse,
)
from app.services.meta_service import (
    MetaServiceError,
    build_meta_oauth_start,
    connect_client_with_meta,
    decode_meta_state,
    exchange_code_for_token,
)


router = APIRouter(tags=["meta"])


def _get_client_with_assets(db: Session, client_id: int) -> Client:
    statement = (
        select(Client)
        .options(
            selectinload(Client.meta_connections),
            selectinload(Client.ad_accounts),
        )
        .where(Client.id == client_id)
    )
    client = db.scalars(statement).first()
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    return client


def _get_active_connection(client: Client):
    if not client.meta_connections:
        return None
    return sorted(
        client.meta_connections,
        key=lambda item: (item.updated_at, item.id),
        reverse=True,
    )[0]


def _build_overview(client: Client) -> MetaClientOverview:
    connection = _get_active_connection(client)
    ad_accounts = sorted(client.ad_accounts, key=lambda item: (not item.is_selected, item.name.lower()))
    return MetaClientOverview(
        client_id=client.id,
        client_name=client.name,
        connection=MetaConnectionRead.model_validate(connection) if connection else None,
        ad_accounts=[AdAccountRead.model_validate(item) for item in ad_accounts],
    )


@router.get("/clients/{client_id}/meta", response_model=MetaClientOverview)
def get_client_meta_overview(
    client_id: int,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> MetaClientOverview:
    client = _get_client_with_assets(db, client_id)
    return _build_overview(client)


@router.post("/clients/{client_id}/meta/oauth/start", response_model=MetaOAuthStartResponse)
def start_meta_oauth(
    client_id: int,
    db: Session = Depends(get_db),
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> MetaOAuthStartResponse:
    client = _get_client_with_assets(db, client_id)
    try:
        payload = build_meta_oauth_start(client, claims)
    except MetaServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return MetaOAuthStartResponse(**payload)


@router.get("/meta/oauth/callback", response_model=MetaConnectResult)
def complete_meta_oauth(
    code: str,
    state: str,
    db: Session = Depends(get_db),
) -> MetaConnectResult:
    try:
        decoded_state = decode_meta_state(state)
        token_payload = exchange_code_for_token(code)
    except MetaServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    client = _get_client_with_assets(db, int(decoded_state["client_id"]))

    try:
        connection, imported_accounts = connect_client_with_meta(
            db,
            client=client,
            access_token=token_payload["access_token"],
            requested_by={
                "sub": decoded_state.get("requested_by_sub"),
                "email": None,
            },
            token_payload=token_payload,
        )
    except MetaServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    db.refresh(client)
    refreshed_client = _get_client_with_assets(db, client.id)
    return MetaConnectResult(
        client_id=refreshed_client.id,
        client_name=refreshed_client.name,
        imported_accounts=imported_accounts,
        connection=MetaConnectionRead.model_validate(connection),
        ad_accounts=[AdAccountRead.model_validate(item) for item in refreshed_client.ad_accounts],
    )


@router.post("/clients/{client_id}/meta/manual-connect", response_model=MetaConnectResult)
def manual_connect_meta(
    client_id: int,
    payload: MetaManualConnectRequest,
    db: Session = Depends(get_db),
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> MetaConnectResult:
    client = _get_client_with_assets(db, client_id)

    try:
        connection, imported_accounts = connect_client_with_meta(
            db,
            client=client,
            access_token=payload.access_token,
            requested_by=claims,
            token_payload=None,
        )
    except MetaServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    refreshed_client = _get_client_with_assets(db, client.id)
    return MetaConnectResult(
        client_id=refreshed_client.id,
        client_name=refreshed_client.name,
        imported_accounts=imported_accounts,
        connection=MetaConnectionRead.model_validate(connection),
        ad_accounts=[AdAccountRead.model_validate(item) for item in refreshed_client.ad_accounts],
    )


@router.post("/clients/{client_id}/meta/sync", response_model=MetaConnectResult)
def sync_meta_accounts(
    client_id: int,
    db: Session = Depends(get_db),
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> MetaConnectResult:
    client = _get_client_with_assets(db, client_id)
    connection = _get_active_connection(client)

    if connection is None or not connection.access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El cliente no tiene una conexion Meta activa.",
        )

    try:
        refreshed_connection, imported_accounts = connect_client_with_meta(
            db,
            client=client,
            access_token=connection.access_token,
            requested_by=claims,
            token_payload=None,
        )
    except MetaServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    refreshed_client = _get_client_with_assets(db, client.id)
    return MetaConnectResult(
        client_id=refreshed_client.id,
        client_name=refreshed_client.name,
        imported_accounts=imported_accounts,
        connection=MetaConnectionRead.model_validate(refreshed_connection),
        ad_accounts=[AdAccountRead.model_validate(item) for item in refreshed_client.ad_accounts],
    )


@router.patch("/clients/{client_id}/meta/accounts", response_model=MetaClientOverview)
def update_selected_meta_accounts(
    client_id: int,
    payload: AdAccountSelectionUpdate,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> MetaClientOverview:
    client = _get_client_with_assets(db, client_id)
    selected_ids = set(payload.selected_account_ids)

    for account in client.ad_accounts:
        account.is_selected = account.id in selected_ids

    db.commit()
    refreshed_client = _get_client_with_assets(db, client.id)
    return _build_overview(refreshed_client)
