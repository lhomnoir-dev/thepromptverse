import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import CreatedAt, UUIDPk

if TYPE_CHECKING:
    from app.models.prompt import Prompt
    from app.models.user import User


class Comment(UUIDPk, CreatedAt, Base):
    __tablename__ = "comments"

    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    prompt_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("prompts.id", ondelete="CASCADE"), index=True)
    content: Mapped[str] = mapped_column(Text)

    author: Mapped["User"] = relationship(lazy="joined")
    prompt: Mapped["Prompt"] = relationship(back_populates="comments")
