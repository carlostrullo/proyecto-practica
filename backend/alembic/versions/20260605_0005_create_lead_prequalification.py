"""create lead prequalification tables

Revision ID: 20260605_0005
Revises: 20260512_0004
Create Date: 2026-06-05 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "20260605_0005"
down_revision: Union[str, None] = "20260512_0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "lead_contacts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("provider", sa.String(length=40), nullable=False),
        sa.Column("location_id", sa.String(length=120), nullable=True),
        sa.Column("external_contact_id", sa.String(length=160), nullable=True),
        sa.Column("full_name", sa.String(length=255), nullable=True),
        sa.Column("first_name", sa.String(length=120), nullable=True),
        sa.Column("last_name", sa.String(length=120), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("phone", sa.String(length=80), nullable=True),
        sa.Column("source", sa.String(length=120), nullable=True),
        sa.Column("status", sa.String(length=60), nullable=False),
        sa.Column("tags", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("assigned_to", sa.String(length=255), nullable=True),
        sa.Column("contact_url", sa.Text(), nullable=True),
        sa.Column("raw_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider",
            "location_id",
            "external_contact_id",
            name="uq_lead_contacts_provider_location_external_contact",
        ),
    )
    op.create_index(op.f("ix_lead_contacts_client_id"), "lead_contacts", ["client_id"], unique=False)
    op.create_index(op.f("ix_lead_contacts_email"), "lead_contacts", ["email"], unique=False)
    op.create_index(op.f("ix_lead_contacts_external_contact_id"), "lead_contacts", ["external_contact_id"], unique=False)
    op.create_index(op.f("ix_lead_contacts_id"), "lead_contacts", ["id"], unique=False)
    op.create_index(op.f("ix_lead_contacts_last_message_at"), "lead_contacts", ["last_message_at"], unique=False)
    op.create_index(op.f("ix_lead_contacts_location_id"), "lead_contacts", ["location_id"], unique=False)
    op.create_index(op.f("ix_lead_contacts_phone"), "lead_contacts", ["phone"], unique=False)
    op.create_index(op.f("ix_lead_contacts_provider"), "lead_contacts", ["provider"], unique=False)
    op.create_index(op.f("ix_lead_contacts_status"), "lead_contacts", ["status"], unique=False)

    op.create_table(
        "lead_conversations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("lead_contact_id", sa.Integer(), nullable=True),
        sa.Column("provider", sa.String(length=40), nullable=False),
        sa.Column("location_id", sa.String(length=120), nullable=True),
        sa.Column("external_conversation_id", sa.String(length=160), nullable=True),
        sa.Column("channel", sa.String(length=80), nullable=True),
        sa.Column("status", sa.String(length=80), nullable=True),
        sa.Column("unread_count", sa.Integer(), nullable=False),
        sa.Column("last_message_body", sa.Text(), nullable=True),
        sa.Column("conversation_url", sa.Text(), nullable=True),
        sa.Column("raw_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["lead_contact_id"], ["lead_contacts.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider",
            "location_id",
            "external_conversation_id",
            name="uq_lead_conversations_provider_location_external_conversation",
        ),
    )
    op.create_index(op.f("ix_lead_conversations_client_id"), "lead_conversations", ["client_id"], unique=False)
    op.create_index(
        op.f("ix_lead_conversations_external_conversation_id"),
        "lead_conversations",
        ["external_conversation_id"],
        unique=False,
    )
    op.create_index(op.f("ix_lead_conversations_id"), "lead_conversations", ["id"], unique=False)
    op.create_index(op.f("ix_lead_conversations_last_message_at"), "lead_conversations", ["last_message_at"], unique=False)
    op.create_index(op.f("ix_lead_conversations_lead_contact_id"), "lead_conversations", ["lead_contact_id"], unique=False)
    op.create_index(op.f("ix_lead_conversations_location_id"), "lead_conversations", ["location_id"], unique=False)
    op.create_index(op.f("ix_lead_conversations_provider"), "lead_conversations", ["provider"], unique=False)

    op.create_table(
        "lead_messages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("lead_contact_id", sa.Integer(), nullable=True),
        sa.Column("lead_conversation_id", sa.Integer(), nullable=True),
        sa.Column("provider", sa.String(length=40), nullable=False),
        sa.Column("location_id", sa.String(length=120), nullable=True),
        sa.Column("external_message_id", sa.String(length=180), nullable=True),
        sa.Column("direction", sa.String(length=40), nullable=False),
        sa.Column("message_type", sa.String(length=80), nullable=True),
        sa.Column("sender_type", sa.String(length=80), nullable=True),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("raw_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["lead_contact_id"], ["lead_contacts.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["lead_conversation_id"], ["lead_conversations.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider",
            "location_id",
            "external_message_id",
            name="uq_lead_messages_provider_location_external_message",
        ),
    )
    op.create_index(op.f("ix_lead_messages_client_id"), "lead_messages", ["client_id"], unique=False)
    op.create_index(op.f("ix_lead_messages_direction"), "lead_messages", ["direction"], unique=False)
    op.create_index(op.f("ix_lead_messages_external_message_id"), "lead_messages", ["external_message_id"], unique=False)
    op.create_index(op.f("ix_lead_messages_id"), "lead_messages", ["id"], unique=False)
    op.create_index(op.f("ix_lead_messages_lead_contact_id"), "lead_messages", ["lead_contact_id"], unique=False)
    op.create_index(op.f("ix_lead_messages_lead_conversation_id"), "lead_messages", ["lead_conversation_id"], unique=False)
    op.create_index(op.f("ix_lead_messages_location_id"), "lead_messages", ["location_id"], unique=False)
    op.create_index(op.f("ix_lead_messages_provider"), "lead_messages", ["provider"], unique=False)
    op.create_index(op.f("ix_lead_messages_sent_at"), "lead_messages", ["sent_at"], unique=False)

    op.create_table(
        "lead_scores",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("lead_contact_id", sa.Integer(), nullable=True),
        sa.Column("lead_conversation_id", sa.Integer(), nullable=True),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("reasons", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("objections", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("next_best_action", sa.Text(), nullable=True),
        sa.Column("model_version", sa.String(length=120), nullable=True),
        sa.Column("rules_version", sa.String(length=120), nullable=True),
        sa.Column("raw_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["lead_contact_id"], ["lead_contacts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["lead_conversation_id"], ["lead_conversations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_lead_scores_category"), "lead_scores", ["category"], unique=False)
    op.create_index(op.f("ix_lead_scores_client_id"), "lead_scores", ["client_id"], unique=False)
    op.create_index(op.f("ix_lead_scores_id"), "lead_scores", ["id"], unique=False)
    op.create_index(op.f("ix_lead_scores_lead_contact_id"), "lead_scores", ["lead_contact_id"], unique=False)
    op.create_index(op.f("ix_lead_scores_lead_conversation_id"), "lead_scores", ["lead_conversation_id"], unique=False)

    op.create_table(
        "agent_decisions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("lead_contact_id", sa.Integer(), nullable=True),
        sa.Column("lead_conversation_id", sa.Integer(), nullable=True),
        sa.Column("decision_type", sa.String(length=80), nullable=False),
        sa.Column("action", sa.String(length=120), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("input_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("output_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("sources", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["lead_contact_id"], ["lead_contacts.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["lead_conversation_id"], ["lead_conversations.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_agent_decisions_client_id"), "agent_decisions", ["client_id"], unique=False)
    op.create_index(op.f("ix_agent_decisions_decision_type"), "agent_decisions", ["decision_type"], unique=False)
    op.create_index(op.f("ix_agent_decisions_id"), "agent_decisions", ["id"], unique=False)
    op.create_index(op.f("ix_agent_decisions_lead_contact_id"), "agent_decisions", ["lead_contact_id"], unique=False)
    op.create_index(op.f("ix_agent_decisions_lead_conversation_id"), "agent_decisions", ["lead_conversation_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_agent_decisions_lead_conversation_id"), table_name="agent_decisions")
    op.drop_index(op.f("ix_agent_decisions_lead_contact_id"), table_name="agent_decisions")
    op.drop_index(op.f("ix_agent_decisions_id"), table_name="agent_decisions")
    op.drop_index(op.f("ix_agent_decisions_decision_type"), table_name="agent_decisions")
    op.drop_index(op.f("ix_agent_decisions_client_id"), table_name="agent_decisions")
    op.drop_table("agent_decisions")

    op.drop_index(op.f("ix_lead_scores_lead_conversation_id"), table_name="lead_scores")
    op.drop_index(op.f("ix_lead_scores_lead_contact_id"), table_name="lead_scores")
    op.drop_index(op.f("ix_lead_scores_id"), table_name="lead_scores")
    op.drop_index(op.f("ix_lead_scores_client_id"), table_name="lead_scores")
    op.drop_index(op.f("ix_lead_scores_category"), table_name="lead_scores")
    op.drop_table("lead_scores")

    op.drop_index(op.f("ix_lead_messages_sent_at"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_provider"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_location_id"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_lead_conversation_id"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_lead_contact_id"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_id"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_external_message_id"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_direction"), table_name="lead_messages")
    op.drop_index(op.f("ix_lead_messages_client_id"), table_name="lead_messages")
    op.drop_table("lead_messages")

    op.drop_index(op.f("ix_lead_conversations_provider"), table_name="lead_conversations")
    op.drop_index(op.f("ix_lead_conversations_location_id"), table_name="lead_conversations")
    op.drop_index(op.f("ix_lead_conversations_lead_contact_id"), table_name="lead_conversations")
    op.drop_index(op.f("ix_lead_conversations_last_message_at"), table_name="lead_conversations")
    op.drop_index(op.f("ix_lead_conversations_id"), table_name="lead_conversations")
    op.drop_index(op.f("ix_lead_conversations_external_conversation_id"), table_name="lead_conversations")
    op.drop_index(op.f("ix_lead_conversations_client_id"), table_name="lead_conversations")
    op.drop_table("lead_conversations")

    op.drop_index(op.f("ix_lead_contacts_status"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_provider"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_phone"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_location_id"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_last_message_at"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_id"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_external_contact_id"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_email"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_client_id"), table_name="lead_contacts")
    op.drop_table("lead_contacts")
