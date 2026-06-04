from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_claims
from app.models.client import Client
from app.schemas.client import (
    ClientAssignmentUpdate,
    ClientCreate,
    ClientRead,
    ClientReportSettingsUpdate,
    ClientUpdate,
)


router = APIRouter(prefix="/clients", tags=["clients"])


def _get_client_or_404(db: Session, client_id: int) -> Client:
    client = db.get(Client, client_id)
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    return client


@router.get("", response_model=list[ClientRead])
def list_clients(
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> list[Client]:
    statement = select(Client).order_by(Client.created_at.desc(), Client.id.desc())
    return list(db.scalars(statement).all())


@router.post("", response_model=ClientRead, status_code=status.HTTP_201_CREATED)
def create_client(
    payload: ClientCreate,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> Client:
    client = Client(**payload.model_dump())
    db.add(client)
    db.commit()
    db.refresh(client)
    return client


@router.get("/{client_id}", response_model=ClientRead)
def get_client(
    client_id: int,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> Client:
    return _get_client_or_404(db, client_id)


@router.patch("/{client_id}", response_model=ClientRead)
def update_client(
    client_id: int,
    payload: ClientUpdate,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> Client:
    client = _get_client_or_404(db, client_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(client, field, value)

    db.commit()
    db.refresh(client)
    return client


@router.patch("/{client_id}/assignment", response_model=ClientRead)
def update_client_assignment(
    client_id: int,
    payload: ClientAssignmentUpdate,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> Client:
    client = _get_client_or_404(db, client_id)

    for field, value in payload.model_dump().items():
        setattr(client, field, value)

    db.commit()
    db.refresh(client)
    return client


@router.patch("/{client_id}/report-settings", response_model=ClientRead)
def update_client_report_settings(
    client_id: int,
    payload: ClientReportSettingsUpdate,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> Client:
    client = _get_client_or_404(db, client_id)

    for field, value in payload.model_dump().items():
        setattr(client, field, value)

    db.commit()
    db.refresh(client)
    return client


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_client(
    client_id: int,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> Response:
    client = _get_client_or_404(db, client_id)
    db.delete(client)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
