from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from io import BytesIO

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user_claims
from app.schemas.lead import (
    LeadContactDetailRead,
    LeadContactRead,
    LeadBulkSyncJobRead,
    LeadFeedbackRequest,
    LeadIngestResponse,
    LeadReviewSummary,
    LeadScoreBatchResponse,
    LeadSourceRead,
    LeadSyncSampleResponse,
)
from app.services.lead_service import (
    LeadServiceError,
    create_ghl_bulk_sync_job,
    export_ghl_conversations_archive,
    export_stored_ghl_conversations_archive,
    get_lead,
    get_ghl_bulk_sync_job,
    get_lead_review_summary,
    ingest_ghl_event,
    list_lead_sources,
    list_leads,
    record_lead_feedback,
    score_lead,
    score_leads_for_source,
    run_ghl_bulk_sync_job,
    sync_ghl_conversations_sample,
)


router = APIRouter(prefix="/leads", tags=["leads"])


def _verify_webhook_secret(x_altinea_webhook_secret: str | None = Header(default=None)) -> None:
    settings = get_settings()
    if settings.LEAD_WEBHOOK_SHARED_SECRET and x_altinea_webhook_secret != settings.LEAD_WEBHOOK_SHARED_SECRET:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook secret.")


@router.get("", response_model=list[LeadContactRead])
def get_leads(
    client_id: int | None = Query(default=None),
    location_id: str | None = Query(default=None),
    review_filter: str | None = Query(default=None),
    category_filter: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> list[LeadContactRead]:
    try:
        return list_leads(
            db,
            client_id=client_id,
            location_id=location_id,
            review_filter=review_filter,
            category_filter=category_filter,
            limit=limit,
            offset=offset,
        )
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/sources", response_model=list[LeadSourceRead])
def get_lead_sources(
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> list[LeadSourceRead]:
    return list_lead_sources(db)


@router.get("/review-summary", response_model=LeadReviewSummary)
def get_leads_review_summary(
    client_id: int | None = Query(default=None),
    location_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadReviewSummary:
    return get_lead_review_summary(db, client_id=client_id, location_id=location_id)


@router.get("/ghl/export")
def export_ghl_conversations(
    client_id: int = Query(...),
    location_id: str | None = Query(default=None),
    max_conversations: int = Query(default=20_000, ge=1, le=20_000),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> StreamingResponse:
    try:
        archive, filename = export_ghl_conversations_archive(
            db,
            client_id=client_id,
            location_id=location_id,
            max_conversations=max_conversations,
        )
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return StreamingResponse(
        BytesIO(archive),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/ghl/import", response_model=LeadBulkSyncJobRead, status_code=status.HTTP_202_ACCEPTED)
def start_ghl_conversations_import(
    background_tasks: BackgroundTasks,
    client_id: int = Query(...),
    location_id: str | None = Query(default=None),
    max_conversations: int = Query(default=20_000, ge=1, le=20_000),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadBulkSyncJobRead:
    try:
        job = create_ghl_bulk_sync_job(
            client_id=client_id,
            location_id=location_id,
            max_conversations=max_conversations,
        )
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if job.status == "queued":
        background_tasks.add_task(run_ghl_bulk_sync_job, job.job_id)
    return job


@router.get("/ghl/import/{job_id}", response_model=LeadBulkSyncJobRead)
def get_ghl_conversations_import(
    job_id: str,
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadBulkSyncJobRead:
    try:
        return get_ghl_bulk_sync_job(job_id)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/ghl/export-stored")
def export_stored_ghl_conversations(
    client_id: int = Query(...),
    location_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> StreamingResponse:
    try:
        archive, filename = export_stored_ghl_conversations_archive(
            db,
            client_id=client_id,
            location_id=location_id,
        )
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return StreamingResponse(
        BytesIO(archive),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/score-batch", response_model=LeadScoreBatchResponse, status_code=status.HTTP_201_CREATED)
def score_leads_batch(
    client_id: int = Query(...),
    location_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadScoreBatchResponse:
    try:
        return score_leads_for_source(db, client_id=client_id, location_id=location_id, limit=limit)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/{lead_id}/score", response_model=LeadContactRead, status_code=status.HTTP_201_CREATED)
def score_lead_detail(
    lead_id: int,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadContactRead:
    try:
        return score_lead(db, lead_id)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{lead_id}/feedback", response_model=LeadContactDetailRead, status_code=status.HTTP_201_CREATED)
def save_lead_feedback(
    lead_id: int,
    payload: LeadFeedbackRequest,
    db: Session = Depends(get_db),
    claims: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadContactDetailRead:
    try:
        return record_lead_feedback(db, lead_id=lead_id, payload=payload, reviewer=claims)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/{lead_id}", response_model=LeadContactDetailRead)
def get_lead_detail(
    lead_id: int,
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadContactDetailRead:
    try:
        return get_lead(db, lead_id)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/webhooks/ghl/inbound-message", response_model=LeadIngestResponse, status_code=status.HTTP_201_CREATED)
async def ingest_ghl_inbound_message(
    request: Request,
    client_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    _: None = Depends(_verify_webhook_secret),
) -> LeadIngestResponse:
    payload = await request.json()
    if not isinstance(payload, dict):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Webhook payload must be a JSON object.")
    try:
        return ingest_ghl_event(db, payload=payload, client_id=client_id)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/ghl/sync-sample", response_model=LeadSyncSampleResponse, status_code=status.HTTP_201_CREATED)
def sync_ghl_sample(
    client_id: int = Query(...),
    location_id: str | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=25),
    db: Session = Depends(get_db),
    _: dict[str, Any] = Depends(get_current_user_claims),
) -> LeadSyncSampleResponse:
    try:
        return sync_ghl_conversations_sample(db, client_id=client_id, limit=limit, location_id=location_id)
    except LeadServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
