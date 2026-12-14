import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, Table, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import CreatedAt, UUIDPk, utcnow

if TYPE_CHECKING:
    from app.models.comment import Comment
    from app.models.user import User

CATEGORIES = ("redaction", "code", "image", "marketing", "productivite", "autre")


class PromptStatus:
    DRAFT = "draft"
    PENDING = "pending"  # en modération
    PUBLISHED = "published"
    REJECTED = "rejected"


prompt_tags = Table(
    "prompt_tags",
    Base.metadata,
    Column("prompt_id", Uuid, ForeignKey("prompts.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
    Index("ix_prompt_tags_tag_id", "tag_id"),
)


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(40), unique=True, index=True)


class Prompt(UUIDPk, CreatedAt, Base):
    __tablename__ = "prompts"

    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(280), default="")
    content: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(32), index=True)
    status: Mapped[str] = mapped_column(String(16), default=PromptStatus.PUBLISHED, index=True)
    moderation_reason: Mapped[str | None] = mapped_column(String(280), nullable=True)
    score: Mapped[int] = mapped_column(Integer, default=0, index=True)
    upvotes: Mapped[int] = mapped_column(Integer, default=0)
    downvotes: Mapped[int] = mapped_column(Integer, default=0)
    views: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    author: Mapped["User"] = relationship(back_populates="prompts", lazy="joined")
    tags: Mapped[list[Tag]] = relationship(secondary=prompt_tags, lazy="selectin", order_by=Tag.name)
    comments: Mapped[list["Comment"]] = relationship(
        back_populates="prompt", cascade="all, delete-orphan", passive_deletes=True
    )
