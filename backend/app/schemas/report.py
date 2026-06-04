from datetime import date, datetime

from typing import Any

from pydantic import BaseModel, ConfigDict, Field, computed_field


class ReportMetrics(BaseModel):
    spend: float = 0
    impressions: int = 0
    reach: int = 0
    clicks: int = 0
    link_clicks: int = 0
    ctr: float = 0
    cpc: float = 0
    cpm: float = 0
    leads: int = 0
    messages: int = 0
    profile_visits: int = 0
    purchases: int = 0
    engagements: int = 0
    followers: int = 0
    reactions: int = 0
    comments: int = 0
    shares: int = 0
    saves: int = 0
    video_views: int = 0
    message_destinations: dict[str, int] = Field(default_factory=dict)
    results: int = 0
    result_label: str = "Resultados"
    cost_per_result: float | None = None
    cost_per_lead: float | None = None

    @computed_field
    @property
    def engagement_rate(self) -> float:
        if self.reach <= 0:
            return 0
        return round((self.clicks / self.reach) * 100, 2)


class ReportAccountBreakdown(BaseModel):
    ad_account_id: int
    meta_account_id: str
    name: str
    currency: str | None = None
    metrics: ReportMetrics
    error: str | None = None


class ReportAdBreakdown(BaseModel):
    ad_id: str | None = None
    ad_name: str
    adset_id: str | None = None
    adset_name: str | None = None
    campaign_id: str | None = None
    campaign_name: str
    objective_type: str
    objective_label: str
    optimization_goal: str | None = None
    destination_type: str | None = None
    message_destinations: list[str] = Field(default_factory=list)
    primary_metric_label: str
    primary_metric_value: int
    thumbnail_url: str | None = None
    metrics: ReportMetrics


class ReportCampaignSection(BaseModel):
    campaign_id: str | None = None
    campaign_name: str
    adset_id: str | None = None
    adset_name: str | None = None
    objective_type: str
    objective_label: str
    campaign_objective_label: str | None = None
    optimization_goal: str | None = None
    destination_type: str | None = None
    message_destinations: list[str] = Field(default_factory=list)
    adset_raw: dict[str, Any] = Field(default_factory=dict)
    primary_metric_label: str
    primary_metric_value: int
    currency: str | None = None
    metrics: ReportMetrics
    campaign_metrics: ReportMetrics | None = None
    ads: list[ReportAdBreakdown] = Field(default_factory=list)


class ManualReportGenerateRequest(BaseModel):
    client_id: int
    since: date
    until: date
    account_ids: list[int] | None = None
    include_inactive_with_results: bool = True
    report_type: str = Field(default="monthly_executive", max_length=80)
    notes: str | None = Field(default=None, max_length=800)


class ManualReportBulkGenerateRequest(BaseModel):
    client_id: int
    since: date
    until: date
    account_ids: list[int] | None = None
    include_inactive_with_results: bool = True
    report_type: str = Field(default="monthly_executive", max_length=80)
    notes: str | None = Field(default=None, max_length=800)


class ManualReportPreview(BaseModel):
    id: int
    client_id: int
    client_name: str
    report_type: str
    status: str
    period_start: date
    period_end: date
    currency: str | None = None
    accounts_count: int
    generated_at: datetime
    metrics: ReportMetrics
    objective_label: str = "Reporte Meta Ads"
    insights: list[str]
    recommendations: list[str]
    account_breakdown: list[ReportAccountBreakdown]
    campaign_sections: list[ReportCampaignSection] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ManualReportBulkItem(BaseModel):
    ad_account_id: int
    meta_account_id: str
    account_name: str
    currency: str | None = None
    report: ManualReportPreview | None = None
    error: str | None = None
    needs_reconnect: bool = False


class ManualReportBulkResponse(BaseModel):
    client_id: int
    client_name: str
    generated_count: int
    failed_count: int
    needs_reconnect: bool = False
    results: list[ManualReportBulkItem]


class ReportRead(BaseModel):
    id: int
    client_id: int
    client_name: str
    report_type: str
    status: str
    period_start: date
    period_end: date
    currency: str | None = None
    accounts_count: int
    metrics: ReportMetrics
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
