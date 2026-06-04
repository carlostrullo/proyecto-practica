from typing import Any

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_claims
from app.schemas.report import (
    ManualReportBulkGenerateRequest,
    ManualReportBulkResponse,
    ManualReportGenerateRequest,
    ManualReportPreview,
    ReportRead,
)
from app.services.report_service import (
    MetaReconnectRequired,
    ReportServiceError,
    generate_bulk_manual_meta_reports,
    generate_manual_meta_report,
    get_manual_meta_report,
    list_recent_reports,
    list_stored_manual_meta_reports,
)


router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/recent", response_model=list[ReportRead])
def get_recent_reports(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> list[ReportRead]:
    return list_recent_reports(db, limit=limit)


@router.get("/manual/stored", response_model=ManualReportBulkResponse)
def get_stored_manual_reports(
    client_id: int = Query(...),
    since: date = Query(...),
    until: date = Query(...),
    account_ids: list[int] | None = Query(default=None),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> ManualReportBulkResponse:
    return list_stored_manual_meta_reports(
        db,
        client_id=client_id,
        since=since,
        until=until,
        account_ids=account_ids,
    )


@router.post("/manual", response_model=ManualReportPreview, status_code=status.HTTP_201_CREATED)
def generate_manual_report(
    payload: ManualReportGenerateRequest,
    db: Session = Depends(get_db),
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> ManualReportPreview:
    try:
        return generate_manual_meta_report(db, payload=payload, requested_by=claims)
    except MetaReconnectRequired as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ReportServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/{report_id}", response_model=ManualReportPreview)
def get_manual_report(
    report_id: int,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> ManualReportPreview:
    try:
        return get_manual_meta_report(db, report_id=report_id)
    except ReportServiceError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/manual/bulk", response_model=ManualReportBulkResponse, status_code=status.HTTP_201_CREATED)
def generate_bulk_manual_reports(
    payload: ManualReportBulkGenerateRequest,
    db: Session = Depends(get_db),
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> ManualReportBulkResponse:
    try:
        return generate_bulk_manual_meta_reports(db, payload=payload, requested_by=claims)
    except ReportServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
