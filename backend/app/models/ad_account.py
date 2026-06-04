from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class AdAccount(Base):
    __tablename__ = "ad_accounts"
    __table_args__ = (
        UniqueConstraint("client_id", "meta_account_id", name="uq_ad_accounts_client_meta_account_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    meta_connection_id: Mapped[int | None] = mapped_column(
        ForeignKey("meta_connections.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    meta_account_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    meta_account_ref: Mapped[str | None] = mapped_column(String(80), nullable=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    currency: Mapped[str | None] = mapped_column(String(16), nullable=True)
    timezone_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    account_status: Mapped[str | None] = mapped_column(String(80), nullable=True)
    business_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_selected: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    raw_payload: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    client: Mapped["Client"] = relationship(back_populates="ad_accounts")
    meta_connection: Mapped["MetaConnection | None"] = relationship(back_populates="ad_accounts")
    metric_snapshots: Mapped[list["MetricSnapshot"]] = relationship(back_populates="ad_account")
