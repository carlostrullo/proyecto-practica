from pydantic import BaseModel, EmailStr, Field


class AuthenticatedUser(BaseModel):
    sub: str
    provider: str = "keycloak"
    email: EmailStr | None = None
    username: str | None = None
    full_name: str | None = None
    roles: list[str] = Field(default_factory=list)
