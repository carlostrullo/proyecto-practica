"""scope ad account uniqueness by client

Revision ID: 20260512_0003
Revises: 20260507_0002
Create Date: 2026-05-12 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op


revision: str = "20260512_0003"
down_revision: Union[str, None] = "20260507_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ad_accounts_meta_account_id_key", "ad_accounts", type_="unique")
    op.create_unique_constraint(
        "uq_ad_accounts_client_meta_account_id",
        "ad_accounts",
        ["client_id", "meta_account_id"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_ad_accounts_client_meta_account_id", "ad_accounts", type_="unique")
    op.create_unique_constraint(
        "ad_accounts_meta_account_id_key",
        "ad_accounts",
        ["meta_account_id"],
    )
