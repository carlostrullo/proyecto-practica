from fastapi import APIRouter

from app.api.routes.auth import router as auth_router
from app.api.routes.clients import router as clients_router
from app.api.routes.health import router as health_router
from app.api.routes.leads import router as leads_router
from app.api.routes.meta import router as meta_router
from app.api.routes.reports import router as reports_router


api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(clients_router)
api_router.include_router(health_router)
api_router.include_router(leads_router)
api_router.include_router(meta_router)
api_router.include_router(reports_router)
