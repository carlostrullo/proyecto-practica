from fastapi import APIRouter

from app.core.config import get_settings
from app.core.database import check_database_connection


router = APIRouter(tags=["health"])


@router.get("/health")
def healthcheck() -> dict[str, str]:
    settings = get_settings()
    database_status = "connected" if check_database_connection() else "disconnected"

    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "database": database_status,
    }
