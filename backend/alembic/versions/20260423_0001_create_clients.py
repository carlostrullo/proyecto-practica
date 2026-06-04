"""create clients

Revision ID: 20260423_0001
Revises:
Create Date: 2026-04-23 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "20260423_0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "clients",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("vertical", sa.String(length=120), nullable=True),
        sa.Column("owner_name", sa.String(length=120), nullable=True),
        sa.Column("status", sa.String(length=80), nullable=False),
        sa.Column("channels", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("next_report_at", sa.Date(), nullable=True),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_clients_id"), "clients", ["id"], unique=False)
    op.create_index(op.f("ix_clients_name"), "clients", ["name"], unique=False)

    op.execute(
        """
        INSERT INTO clients
            (name, vertical, owner_name, status, channels, next_report_at, last_sync_at)
        VALUES
            ('Dra. Alejandra', 'Salud estetica', 'Valentina G.', 'Listo',
             '["Meta Ads", "WhatsApp"]'::jsonb, '2026-04-17', now() - interval '9 minutes'),
            ('Clinica North', 'Odontologia', 'Juan S.', 'Revision',
             '["Meta Ads", "Landing"]'::jsonb, '2026-04-18', now() - interval '24 minutes'),
            ('Growth Sprint', 'Coaching y cursos', 'Luisa M.', 'Sync',
             '["Meta Ads", "CRM"]'::jsonb, '2026-04-19', now() - interval '6 minutes'),
            ('Vision Dental', 'Salud', 'Camilo A.', 'Aprobar',
             '["Meta Ads", "Calls"]'::jsonb, '2026-04-22', now() - interval '43 minutes')
        """
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_clients_name"), table_name="clients")
    op.drop_index(op.f("ix_clients_id"), table_name="clients")
    op.drop_table("clients")
