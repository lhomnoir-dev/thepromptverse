import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import CreatedAt, UUIDPk

if TYPE_CHECKING:
    from app.models.user import User


class HelpRequest(UUIDPk, CreatedAt, Base):
    """Demande d'aide du forum (table `requests`)."""

    __tablename__ = "requests"

    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)  # open | resolved

    author: Mapped["User"] = relationship(lazy="joined")


class RequestReply(UUIDPk, CreatedAt, Base):
    """Réponse à une demande d'aide du forum."""

    __tablename__ = "request_replies"

    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("requests.id", ondelete="CASCADE"), index=True)
    content: Mapped[str] = mapped_column(Text)

    author: Mapped["User"] = relationship(lazy="joined")
