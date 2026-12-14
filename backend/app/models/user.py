from typing import TYPE_CHECKING

from sqlalchemy import JSON, Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import CreatedAt, UUIDPk

if TYPE_CHECKING:
    from app.models.prompt import Prompt


class User(UUIDPk, CreatedAt, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    username: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(128))
    bio: Mapped[str] = mapped_column(Text, default="")
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # {"openai": {"cipher": "<Fernet>", "hint": "sk-••••3fA9", "updated_at": "..."}}
    api_keys: Mapped[dict] = mapped_column(JSON, default=dict)

    prompts: Mapped[list["Prompt"]] = relationship(back_populates="author", cascade="all, delete-orphan")
