import uuid

from sqlalchemy import ForeignKey, SmallInteger, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.mixins import CreatedAt, UUIDPk


class Vote(UUIDPk, CreatedAt, Base):
    __tablename__ = "votes"
    __table_args__ = (UniqueConstraint("user_id", "prompt_id", name="uq_vote_user_prompt"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    prompt_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("prompts.id", ondelete="CASCADE"), index=True)
    value: Mapped[int] = mapped_column(SmallInteger)  # +1 ou -1
