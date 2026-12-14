import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import ORMModel

USERNAME_PATTERN = r"^[A-Za-z0-9_.-]{3,40}$"


class UserCreate(BaseModel):
    email: EmailStr
    username: str = Field(pattern=USERNAME_PATTERN)
    password: str = Field(min_length=8, max_length=128)


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    username: str | None = Field(default=None, pattern=USERNAME_PATTERN)
    bio: str | None = Field(default=None, max_length=500)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class AuthorOut(ORMModel):
    id: uuid.UUID
    username: str


class UserPublic(ORMModel):
    id: uuid.UUID
    username: str
    bio: str
    created_at: datetime
    prompt_count: int = 0
    votes_received: int = 0
    favorite_count: int = 0


class UserMe(UserPublic):
    email: EmailStr
    is_admin: bool


class ApiKeyStatus(BaseModel):
    provider: str
    configured: bool
    hint: str | None = None
    updated_at: datetime | None = None


class ApiKeyIn(BaseModel):
    api_key: str = Field(min_length=8, max_length=512)
