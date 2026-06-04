from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings, get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Warm up shared settings during startup.
    app.state.settings = get_settings()
    yield


settings = get_settings()

app = FastAPI(
    title=settings.APP_NAME,
    debug=settings.APP_DEBUG,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/")
def read_root() -> dict[str, str]:
    current_settings: Settings = get_settings()
    return {
        "app": current_settings.APP_NAME,
        "auth_provider": current_settings.AUTH_PROVIDER,
        "message": "API is running",
    }
