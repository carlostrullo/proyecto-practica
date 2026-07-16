from app.models.ad_account import AdAccount
from app.models.base import Base
from app.models.client import Client
from app.models.metric_snapshot import MetricSnapshot
from app.models.meta_connection import MetaConnection
from app.models.lead import AgentDecision, LeadContact, LeadConversation, LeadMessage, LeadScore
from app.models.report import Report
from app.models.user import User

# Import models here when Alembic needs metadata discovery.

__all__ = [
    "AdAccount",
    "AgentDecision",
    "Base",
    "Client",
    "LeadContact",
    "LeadConversation",
    "LeadMessage",
    "LeadScore",
    "MetaConnection",
    "MetricSnapshot",
    "Report",
    "User",
]
