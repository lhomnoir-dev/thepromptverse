import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel
from app.schemas.user import AuthorOut


class HelpRequestIn(BaseModel):
    title: str = Field(min_length=5, max_length=120)
    body: str = Field(min_length=10, max_length=5000)


class HelpRequestStatusIn(BaseModel):
    status: Literal["open", "resolved"]


class HelpRequestOut(ORMModel):
    id: uuid.UUID
    title: str
    body: str
    status: str
    author: AuthorOut
    created_at: datetime
    reply_count: int = 0


class ReplyIn(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


class ReplyOut(ORMModel):
    id: uuid.UUID
    content: str
    author: AuthorOut
    created_at: datetime
