import re
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.models.prompt import CATEGORIES
from app.schemas.common import ORMModel
from app.schemas.user import AuthorOut

Category = Literal["redaction", "code", "image", "marketing", "productivite", "autre"]
assert set(CATEGORIES) == set(Category.__args__)  # noqa: S101

TAG_RE = re.compile(r"[^\w\-]+", re.UNICODE)


def normalize_tags(tags: list[str]) -> list[str]:
    out: list[str] = []
    for raw in tags:
        tag = TAG_RE.sub("", raw.strip().lstrip("#").lower())[:40]
        if tag and tag not in out:
            out.append(tag)
    return out


class PromptBase(BaseModel):
    title: str = Field(min_length=5, max_length=80)
    description: str = Field(default="", max_length=280)
    content: str = Field(min_length=10, max_length=4000)
    category: Category
    tags: list[str] = Field(default_factory=list, max_length=8)

    @field_validator("tags")
    @classmethod
    def _tags(cls, v: list[str]) -> list[str]:
        return normalize_tags(v)

    @field_validator("title", "description", "content")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


class PromptCreate(PromptBase):
    draft: bool = False


class PromptUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=5, max_length=80)
    description: str | None = Field(default=None, max_length=280)
    content: str | None = Field(default=None, min_length=10, max_length=4000)
    category: Category | None = None
    tags: list[str] | None = Field(default=None, max_length=8)
    draft: bool | None = None

    @field_validator("tags")
    @classmethod
    def _tags(cls, v: list[str] | None) -> list[str] | None:
        return None if v is None else normalize_tags(v)


class PromptOut(ORMModel):
    id: uuid.UUID
    title: str
    description: str
    content: str
    category: str
    tags: list[str]
    status: str
    moderation_reason: str | None
    score: int
    upvotes: int
    downvotes: int
    views: int
    comment_count: int = 0
    author: AuthorOut
    created_at: datetime
    updated_at: datetime
    my_vote: int = 0
    is_favorite: bool = False

    @field_validator("tags", mode="before")
    @classmethod
    def _tag_names(cls, v):
        return [t if isinstance(t, str) else t.name for t in v]


class VoteIn(BaseModel):
    value: Literal[-1, 0, 1]


class VoteOut(BaseModel):
    score: int
    upvotes: int
    downvotes: int
    my_vote: int


class CommentIn(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class CommentOut(ORMModel):
    id: uuid.UUID
    content: str
    author: AuthorOut
    created_at: datetime


class ReportIn(BaseModel):
    reason: str = Field(min_length=3, max_length=280)


class FacetCount(BaseModel):
    name: str
    count: int


class Facets(BaseModel):
    categories: list[FacetCount]
    tags: list[FacetCount]
