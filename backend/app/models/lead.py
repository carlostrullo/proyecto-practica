from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class LeadContact(Base):
    __tablename__ = "lead_contacts"
    __table_args__ = (
        UniqueConstraint(
            "provider",
            "location_id",
            "external_contact_id",
            name="uq_lead_contacts_provider_location_external_contact",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(40), default="ghl", nullable=False, index=True)
    location_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    external_contact_id: Mapped[str | None] = mapped_column(String(160), nullable=True, index=True)
    full_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    first_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    last_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(60), default="new", nullable=False, index=True)
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    assigned_to: Mapped[str | None] = mapped_column(String(255), nullable=True)
    contact_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    raw_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    last_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    conversations: Mapped[list["LeadConversation"]] = relationship(
        back_populates="contact",
        cascade="all, delete-orphan",
    )
    messages: Mapped[list["LeadMessage"]] = relationship(
        back_populates="contact",
        cascade="all, delete-orphan",
    )
    scores: Mapped[list["LeadScore"]] = relationship(
        back_populates="contact",
        cascade="all, delete-orphan",
    )
    decisions: Mapped[list["AgentDecision"]] = relationship(
        back_populates="contact",
        cascade="all, delete-orphan",
    )


class LeadConversation(Base):
    __tablename__ = "lead_conversations"
    __table_args__ = (
        UniqueConstraint(
            "provider",
            "location_id",
            "external_conversation_id",
            name="uq_lead_conversations_provider_location_external_conversation",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    lead_contact_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_contacts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    provider: Mapped[str] = mapped_column(String(40), default="ghl", nullable=False, index=True)
    location_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    external_conversation_id: Mapped[str | None] = mapped_column(String(160), nullable=True, index=True)
    channel: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str | None] = mapped_column(String(80), nullable=True)
    unread_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_message_body: Mapped[str | None] = mapped_column(Text, nullable=True)
    conversation_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    raw_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    last_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    contact: Mapped["LeadContact | None"] = relationship(back_populates="conversations")
    messages: Mapped[list["LeadMessage"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
    )
    scores: Mapped[list["LeadScore"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
    )
    decisions: Mapped[list["AgentDecision"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
    )


class LeadMessage(Base):
    __tablename__ = "lead_messages"
    __table_args__ = (
        UniqueConstraint(
            "provider",
            "location_id",
            "external_message_id",
            name="uq_lead_messages_provider_location_external_message",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    lead_contact_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_contacts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    lead_conversation_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_conversations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    provider: Mapped[str] = mapped_column(String(40), default="ghl", nullable=False, index=True)
    location_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    external_message_id: Mapped[str | None] = mapped_column(String(180), nullable=True, index=True)
    direction: Mapped[str] = mapped_column(String(40), default="inbound", nullable=False, index=True)
    message_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    sender_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    raw_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    contact: Mapped["LeadContact | None"] = relationship(back_populates="messages")
    conversation: Mapped["LeadConversation | None"] = relationship(back_populates="messages")


class LeadScore(Base):
    __tablename__ = "lead_scores"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    lead_contact_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_contacts.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    lead_conversation_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_conversations.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    category: Mapped[str] = mapped_column(String(40), default="no_calificado", nullable=False, index=True)
    confidence: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    reasons: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    objections: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    next_best_action: Mapped[str | None] = mapped_column(Text, nullable=True)
    model_version: Mapped[str | None] = mapped_column(String(120), nullable=True)
    rules_version: Mapped[str | None] = mapped_column(String(120), nullable=True)
    raw_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    contact: Mapped["LeadContact | None"] = relationship(back_populates="scores")
    conversation: Mapped["LeadConversation | None"] = relationship(back_populates="scores")


class AgentDecision(Base):
    __tablename__ = "agent_decisions"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    lead_contact_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_contacts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    lead_conversation_id: Mapped[int | None] = mapped_column(
        ForeignKey("lead_conversations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    decision_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(120), nullable=False)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    input_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    output_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    sources: Mapped[list[dict]] = mapped_column(JSONB, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    contact: Mapped["LeadContact | None"] = relationship(back_populates="decisions")
    conversation: Mapped["LeadConversation | None"] = relationship(back_populates="decisions")
