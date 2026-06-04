from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class ClientBase(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    vertical: str | None = Field(default=None, max_length=120)
    owner_name: str | None = Field(default=None, max_length=120)
    status: str = Field(default="active", max_length=80)
    channels: list[str] = Field(default_factory=list)
    assigned_user_sub: str | None = Field(default=None, max_length=255)
    assigned_user_email: str | None = Field(default=None, max_length=255)
    assigned_user_name: str | None = Field(default=None, max_length=255)
    report_mode: str = Field(default="manual", max_length=40)
    report_frequency: str = Field(default="monthly", max_length=40)
    report_day_of_month: int | None = Field(default=None, ge=1, le=31)
    report_timezone: str | None = Field(default="America/Bogota", max_length=80)
    report_enabled: bool = False
    next_report_at: date | None = None
    last_sync_at: datetime | None = None


class ClientCreate(ClientBase):
    pass


class ClientUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=180)
    vertical: str | None = Field(default=None, max_length=120)
    owner_name: str | None = Field(default=None, max_length=120)
    status: str | None = Field(default=None, max_length=80)
    channels: list[str] | None = None
    assigned_user_sub: str | None = Field(default=None, max_length=255)
    assigned_user_email: str | None = Field(default=None, max_length=255)
    assigned_user_name: str | None = Field(default=None, max_length=255)
    report_mode: str | None = Field(default=None, max_length=40)
    report_frequency: str | None = Field(default=None, max_length=40)
    report_day_of_month: int | None = Field(default=None, ge=1, le=31)
    report_timezone: str | None = Field(default=None, max_length=80)
    report_enabled: bool | None = None
    next_report_at: date | None = None
    last_sync_at: datetime | None = None


class ClientAssignmentUpdate(BaseModel):
    assigned_user_sub: str | None = Field(default=None, max_length=255)
    assigned_user_email: str | None = Field(default=None, max_length=255)
    assigned_user_name: str | None = Field(default=None, max_length=255)


class ClientReportSettingsUpdate(BaseModel):
    report_mode: str = Field(default="manual", max_length=40)
    report_frequency: str = Field(default="monthly", max_length=40)
    report_day_of_month: int | None = Field(default=None, ge=1, le=31)
    report_timezone: str | None = Field(default="America/Bogota", max_length=80)
    report_enabled: bool = False
    next_report_at: date | None = None


class ClientRead(ClientBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
