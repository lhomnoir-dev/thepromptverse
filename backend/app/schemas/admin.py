import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.common import ORMModel
from app.schemas.user import AuthorOut


class Stats(BaseModel):
    users: int
    prompts: int
    published_prompts: int
    pending_prompts: int
    rejected_prompts: int
    votes: int
    comments: int
    open_requests: int
    open_reports: int
    new_users_7d: int
    new_prompts_7d: int


class ReportPrompt(ORMModel):
    id: uuid.UUID
    title: str
    status: str


class ReportOut(ORMModel):
    id: uuid.UUID
    reason: str
    status: str
    created_at: datetime
    reporter: AuthorOut
    prompt: ReportPrompt


class ReportAction(BaseModel):
    action: Literal["dismiss", "unpublish", "delete"]


class AdminUserOut(ORMModel):
    id: uuid.UUID
    username: str
    email: str
    is_admin: bool
    is_active: bool
    created_at: datetime


class AdminUserUpdate(BaseModel):
    is_active: bool | None = None
    is_admin: bool | None = None
