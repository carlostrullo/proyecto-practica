"""extend clients with meta connection and report settings

Revision ID: 20260507_0002
Revises: 20260423_0001
Create Date: 2026-05-07 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "20260507_0002"
down_revision: Union[str, None] = "20260423_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("clients", sa.Column("assigned_user_sub", sa.String(length=255), nullable=True))
    op.add_column("clients", sa.Column("assigned_user_email", sa.String(length=255), nullable=True))
    op.add_column("clients", sa.Column("assigned_user_name", sa.String(length=255), nullable=True))
    op.add_column(
        "clients",
        sa.Column("report_mode", sa.String(length=40), server_default="manual", nullable=False),
    )
    op.add_column(
        "clients",
        sa.Column("report_frequency", sa.String(length=40), server_default="monthly", nullable=False),
    )
    op.add_column("clients", sa.Column("report_day_of_month", sa.Integer(), nullable=True))
    op.add_column(
        "clients",
        sa.Column("report_timezone", sa.String(length=80), server_default="America/Bogota", nullable=True),
    )
    op.add_column(
        "clients",
        sa.Column("report_enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.create_index(op.f("ix_clients_assigned_user_sub"), "clients", ["assigned_user_sub"], unique=False)

    op.create_table(
        "meta_connections",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("provider", sa.String(length=40), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=False),
        sa.Column("meta_user_id", sa.String(length=80), nullable=True),
        sa.Column("meta_user_name", sa.String(length=255), nullable=True),
        sa.Column("access_token", sa.Text(), nullable=False),
        sa.Column("token_type", sa.String(length=40), nullable=True),
        sa.Column("permissions", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_sub", sa.String(length=255), nullable=True),
        sa.Column("created_by_email", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_meta_connections_client_id"), "meta_connections", ["client_id"], unique=False)
    op.create_index(op.f("ix_meta_connections_id"), "meta_connections", ["id"], unique=False)

    op.create_table(
        "ad_accounts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=False),
        sa.Column("meta_connection_id", sa.Integer(), nullable=True),
        sa.Column("meta_account_id", sa.String(length=80), nullable=False),
        sa.Column("meta_account_ref", sa.String(length=80), nullable=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("currency", sa.String(length=16), nullable=True),
        sa.Column("timezone_name", sa.String(length=120), nullable=True),
        sa.Column("account_status", sa.String(length=80), nullable=True),
        sa.Column("business_name", sa.String(length=255), nullable=True),
        sa.Column("is_selected", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("raw_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["client_id"], ["clients.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["meta_connection_id"], ["meta_connections.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("meta_account_id"),
    )
    op.create_index(op.f("ix_ad_accounts_client_id"), "ad_accounts", ["client_id"], unique=False)
    op.create_index(op.f("ix_ad_accounts_id"), "ad_accounts", ["id"], unique=False)
    op.create_index(op.f("ix_ad_accounts_meta_account_id"), "ad_accounts", ["meta_account_id"], unique=False)
    op.create_index(op.f("ix_ad_accounts_meta_connection_id"), "ad_accounts", ["meta_connection_id"], unique=False)

    op.alter_column("clients", "report_mode", server_default=None)
    op.alter_column("clients", "report_frequency", server_default=None)
    op.alter_column("clients", "report_timezone", server_default=None)
    op.alter_column("clients", "report_enabled", server_default=None)


def downgrade() -> None:
    op.drop_index(op.f("ix_ad_accounts_meta_connection_id"), table_name="ad_accounts")
    op.drop_index(op.f("ix_ad_accounts_meta_account_id"), table_name="ad_accounts")
    op.drop_index(op.f("ix_ad_accounts_id"), table_name="ad_accounts")
    op.drop_index(op.f("ix_ad_accounts_client_id"), table_name="ad_accounts")
    op.drop_table("ad_accounts")

    op.drop_index(op.f("ix_meta_connections_id"), table_name="meta_connections")
    op.drop_index(op.f("ix_meta_connections_client_id"), table_name="meta_connections")
    op.drop_table("meta_connections")

    op.drop_index(op.f("ix_clients_assigned_user_sub"), table_name="clients")
    op.drop_column("clients", "report_enabled")
    op.drop_column("clients", "report_timezone")
    op.drop_column("clients", "report_day_of_month")
    op.drop_column("clients", "report_frequency")
    op.drop_column("clients", "report_mode")
    op.drop_column("clients", "assigned_user_name")
    op.drop_column("clients", "assigned_user_email")
    op.drop_column("clients", "assigned_user_sub")
