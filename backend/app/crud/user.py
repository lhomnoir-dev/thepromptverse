import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import encryption
from app.core.security import hash_password, verify_password
from app.models import Favorite, Prompt, User
from app.models.prompt import PromptStatus
from app.schemas.user import ApiKeyStatus, UserCreate

PROVIDERS = ("openai", "anthropic", "gemini")


def get(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def get_by_username(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.username) == username.lower()))


def create(db: Session, data: UserCreate, is_admin: bool = False) -> User:
    user = User(
        email=data.email.lower(),
        username=data.username,
        hashed_password=hash_password(data.password),
        is_admin=is_admin,
        api_keys={},
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate(db: Session, email: str, password: str) -> User | None:
    user = get_by_email(db, email)
    if not user or not verify_password(password, user.hashed_password):
        return None
    return user


def stats(db: Session, user: User) -> dict:
    prompt_count = db.scalar(
        select(func.count()).select_from(Prompt).where(
            Prompt.author_id == user.id, Prompt.status == PromptStatus.PUBLISHED
        )
    )
    votes_received = db.scalar(
        select(func.coalesce(func.sum(Prompt.upvotes), 0)).where(
            Prompt.author_id == user.id, Prompt.status == PromptStatus.PUBLISHED
        )
    )
    favorite_count = db.scalar(select(func.count()).select_from(Favorite).where(Favorite.user_id == user.id))
    return {
        "prompt_count": prompt_count or 0,
        "votes_received": int(votes_received or 0),
        "favorite_count": favorite_count or 0,
    }


# --- Clés API -------------------------------------------------------------


def api_key_statuses(user: User) -> list[ApiKeyStatus]:
    keys = user.api_keys or {}
    out = []
    for provider in PROVIDERS:
        entry = keys.get(provider)
        out.append(
            ApiKeyStatus(
                provider=provider,
                configured=bool(entry),
                hint=entry.get("hint") if entry else None,
                updated_at=entry.get("updated_at") if entry else None,
            )
        )
    return out


def set_api_key(db: Session, user: User, provider: str, api_key: str) -> None:
    keys = dict(user.api_keys or {})
    keys[provider] = {
        "cipher": encryption.encrypt(api_key.strip()),
        "hint": encryption.mask(api_key.strip()),
        "updated_at": datetime.now(UTC).isoformat(),
    }
    user.api_keys = keys  # réassignation pour que SQLAlchemy détecte le changement
    db.commit()


def delete_api_key(db: Session, user: User, provider: str) -> None:
    keys = dict(user.api_keys or {})
    keys.pop(provider, None)
    user.api_keys = keys
    db.commit()


def get_decrypted_api_key(user: User, provider: str) -> str | None:
    entry = (user.api_keys or {}).get(provider)
    if not entry:
        return None
    return encryption.decrypt(entry["cipher"])
