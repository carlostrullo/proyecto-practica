from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class MetaOAuthStartResponse(BaseModel):
    authorization_url: str
    state: str


class MetaManualConnectRequest(BaseModel):
    access_token: str = Field(min_length=10)


class AdAccountSelectionUpdate(BaseModel):
    selected_account_ids: list[int] = Field(default_factory=list)


class AdAccountRead(BaseModel):
    id: int
    meta_account_id: str
    meta_account_ref: str | None = None
    name: str
    currency: str | None = None
    timezone_name: str | None = None
    account_status: str | None = None
    business_name: str | None = None
    is_selected: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MetaConnectionRead(BaseModel):
    id: int
    client_id: int
    provider: str
    status: str
    meta_user_id: str | None = None
    meta_user_name: str | None = None
    permissions: list[str]
    expires_at: datetime | None = None
    last_synced_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MetaClientOverview(BaseModel):
    client_id: int
    client_name: str
    connection: MetaConnectionRead | None = None
    ad_accounts: list[AdAccountRead] = Field(default_factory=list)


class MetaConnectResult(BaseModel):
    client_id: int
    client_name: str
    imported_accounts: int
    connection: MetaConnectionRead
    ad_accounts: list[AdAccountRead]
