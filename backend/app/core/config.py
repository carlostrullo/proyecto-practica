from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "Altinea Core API"
    APP_ENV: str = "development"
    APP_DEBUG: bool = True
    APP_SECRET_KEY: str = "change-this-secret"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/altinea_core"
    BACKEND_CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
    ]
    AUTH_PROVIDER: str = "keycloak"
    KEYCLOAK_SERVER_URL: str = "http://localhost:8081"
    KEYCLOAK_PUBLIC_URL: str = "http://localhost:8081"
    KEYCLOAK_REALM: str = "altinea"
    KEYCLOAK_REALM_ISSUER: str | None = None
    KEYCLOAK_FRONTEND_CLIENT_ID: str = "altinea-frontend"
    KEYCLOAK_VERIFY_AUDIENCE: bool = False
    META_APP_ID: str | None = None
    META_APP_SECRET: str | None = None
    META_REDIRECT_URI: str | None = None
    META_LOGIN_CONFIG_ID: str | None = None
    META_GRAPH_API_VERSION: str = "v24.0"
    META_SCOPES: list[str] = [
        "ads_read",
        "ads_management",
        "business_management",
    ]
    RABBITMQ_URL: str = "amqp://guest:guest@localhost:5672/"

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def keycloak_internal_realm_url(self) -> str:
        return f"{self.KEYCLOAK_SERVER_URL.rstrip('/')}/realms/{self.KEYCLOAK_REALM}"

    @property
    def keycloak_public_realm_url(self) -> str:
        return f"{self.KEYCLOAK_PUBLIC_URL.rstrip('/')}/realms/{self.KEYCLOAK_REALM}"

    @property
    def keycloak_jwks_url(self) -> str:
        return f"{self.keycloak_internal_realm_url}/protocol/openid-connect/certs"


@lru_cache
def get_settings() -> Settings:
    return Settings()
