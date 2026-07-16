from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LeadScoreRead(BaseModel):
    id: int
    score: int
    category: str
    confidence: float
    summary: str | None = None
    reasons: list[str] = Field(default_factory=list)
    objections: list[str] = Field(default_factory=list)
    next_best_action: str | None = None
    model_version: str | None = None
    rules_version: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LeadFeedbackRead(BaseModel):
    id: int
    classification_feedback: str | None = None
    appointment_feedback: str | None = None
    corrected_category: str | None = None
    note: str | None = None
    created_at: datetime


class LeadFeedbackRequest(BaseModel):
    classification_feedback: str | None = None
    appointment_feedback: str | None = None
    corrected_category: str | None = None
    note: str | None = None


class LeadMessageRead(BaseModel):
    id: int
    external_message_id: str | None = None
    direction: str
    message_type: str | None = None
    sender_type: str | None = None
    body: str | None = None
    sent_at: datetime | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LeadConversationRead(BaseModel):
    id: int
    external_conversation_id: str | None = None
    channel: str | None = None
    status: str | None = None
    unread_count: int
    last_message_body: str | None = None
    conversation_url: str | None = None
    last_message_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LeadContactRead(BaseModel):
    id: int
    client_id: int
    provider: str
    location_id: str | None = None
    external_contact_id: str | None = None
    full_name: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    source: str | None = None
    status: str
    tags: list[str] = Field(default_factory=list)
    assigned_to: str | None = None
    contact_url: str | None = None
    last_message_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    latest_conversation: LeadConversationRead | None = None
    latest_score: LeadScoreRead | None = None
    latest_message: LeadMessageRead | None = None
    latest_feedback: LeadFeedbackRead | None = None


class LeadContactDetailRead(LeadContactRead):
    conversations: list[LeadConversationRead] = Field(default_factory=list)
    messages: list[LeadMessageRead] = Field(default_factory=list)
    scores: list[LeadScoreRead] = Field(default_factory=list)
    feedbacks: list[LeadFeedbackRead] = Field(default_factory=list)


class LeadIngestResponse(BaseModel):
    dry_run: bool
    created_contact: bool
    created_conversation: bool
    created_message: bool
    contact: LeadContactRead
    conversation: LeadConversationRead | None = None
    message: LeadMessageRead | None = None
    warnings: list[str] = Field(default_factory=list)


class LeadSyncSampleResponse(BaseModel):
    client_id: int
    location_id: str | None = None
    imported_count: int
    failed_count: int
    auto_scored_count: int = 0
    auto_score_failed_count: int = 0
    results: list[LeadIngestResponse] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)


class LeadBulkSyncJobRead(BaseModel):
    job_id: str
    client_id: int
    location_id: str | None = None
    status: str
    total_available: int | None = None
    imported_conversations: int = 0
    imported_messages: int = 0
    scored_count: int = 0
    failed_count: int = 0
    current_batch: int = 0
    errors: list[str] = Field(default_factory=list)
    started_at: datetime
    finished_at: datetime | None = None


class LeadScoreBatchResponse(BaseModel):
    client_id: int
    location_id: str | None = None
    scored_count: int
    failed_count: int
    results: list[LeadContactRead] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)


class LeadReviewSummary(BaseModel):
    total: int = 0
    scored: int = 0
    no_score: int = 0
    reviewed: int = 0
    pending_review: int = 0
    agreed: int = 0
    corrected: int = 0
    appointment_false_positive: int = 0
    appointment_missed: int = 0
    categories: dict[str, int] = Field(default_factory=dict)
    corrected_categories: dict[str, int] = Field(default_factory=dict)


class LeadSourceRead(BaseModel):
    id: str
    provider: str
    client_id: int
    location_id: str | None = None
    display_name: str
    can_sync: bool
    synced: bool
    leads_count: int
    last_synced_at: datetime | None = None
    status: str


class LeadWebhookPayload(BaseModel):
    client_id: int | None = None
    event: dict[str, Any] | None = None
    payload: dict[str, Any] | None = None

    model_config = ConfigDict(extra="allow")
