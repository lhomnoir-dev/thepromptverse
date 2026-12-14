import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import CreatedAt, UUIDPk

if TYPE_CHECKING:
    from app.models.prompt import Prompt
    from app.models.user import User


class Report(UUIDPk, CreatedAt, Base):
    """Signalement d'un prompt par un utilisateur, traité dans l'administration."""

    __tablename__ = "reports"

    reporter_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    prompt_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("prompts.id", ondelete="CASCADE"), index=True)
    reason: Mapped[str] = mapped_column(String(280))
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)  # open | dismissed | actioned

    reporter: Mapped["User"] = relationship(lazy="joined")
    prompt: Mapped["Prompt"] = relationship(lazy="joined")
