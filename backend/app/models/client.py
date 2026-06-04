from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    vertical: Mapped[str | None] = mapped_column(String(120), nullable=True)
    owner_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(80), default="active", nullable=False)
    channels: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    assigned_user_sub: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    assigned_user_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    assigned_user_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    report_mode: Mapped[str] = mapped_column(String(40), default="manual", nullable=False)
    report_frequency: Mapped[str] = mapped_column(String(40), default="monthly", nullable=False)
    report_day_of_month: Mapped[int | None] = mapped_column(nullable=True)
    report_timezone: Mapped[str | None] = mapped_column(String(80), default="America/Bogota", nullable=True)
    report_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    next_report_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    last_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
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

    meta_connections: Mapped[list["MetaConnection"]] = relationship(
        back_populates="client",
        cascade="all, delete-orphan",
    )
    ad_accounts: Mapped[list["AdAccount"]] = relationship(
        back_populates="client",
        cascade="all, delete-orphan",
    )
    reports: Mapped[list["Report"]] = relationship(
        back_populates="client",
        cascade="all, delete-orphan",
    )
    metric_snapshots: Mapped[list["MetricSnapshot"]] = relationship(
        back_populates="client",
        cascade="all, delete-orphan",
    )
