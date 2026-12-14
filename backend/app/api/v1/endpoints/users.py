from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.api.deps import DB, CurrentUser, OptionalUser
from app.core.encryption import EncryptionNotConfigured
from app.core.security import hash_password, verify_password
from app.crud import prompt as crud_prompt
from app.crud import user as crud_user
from app.models.prompt import PromptStatus
from app.schemas.common import Page
from app.schemas.prompt import PromptOut
from app.schemas.user import ApiKeyIn, ApiKeyStatus, PasswordChange, UserMe, UserPublic, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])
Provider = Literal["openai", "anthropic", "gemini"]


def _me(db, user) -> UserMe:
    out = UserMe.model_validate(user)
    for k, v in crud_user.stats(db, user).items():
        setattr(out, k, v)
    return out


@router.get("/me", response_model=UserMe)
def read_me(user: CurrentUser, db: DB) -> UserMe:
    return _me(db, user)


@router.patch("/me", response_model=UserMe)
def update_me(data: UserUpdate, user: CurrentUser, db: DB) -> UserMe:
    if data.email and data.email.lower() != user.email:
        if crud_user.get_by_email(db, data.email):
            raise HTTPException(status.HTTP_409_CONFLICT, "Cette adresse e-mail est déjà utilisée.")
        user.email = data.email.lower()
    if data.username and data.username != user.username:
        existing = crud_user.get_by_username(db, data.username)
        if existing and existing.id != user.id:
            raise HTTPException(status.HTTP_409_CONFLICT, "Ce nom d'utilisateur est déjà pris.")
        user.username = data.username
    if data.bio is not None:
        user.bio = data.bio.strip()
    db.commit()
    return _me(db, user)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(data: PasswordChange, user: CurrentUser, db: DB) -> Response:
    if not verify_password(data.current_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Mot de passe actuel incorrect.")
    user.hashed_password = hash_password(data.new_password)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/prompts", response_model=Page[PromptOut])
def my_prompts(user: CurrentUser, db: DB, page: int = Query(1, ge=1), page_size: int = Query(24, ge=1, le=100)):
    """Tous mes prompts, y compris brouillons, en modération et refusés."""
    return crud_prompt.search(
        db,
        user,
        author=user.username,
        sort="recent",
        page=page,
        page_size=page_size,
        statuses=(PromptStatus.PUBLISHED, PromptStatus.DRAFT, PromptStatus.PENDING, PromptStatus.REJECTED),
    )


@router.get("/me/favorites", response_model=Page[PromptOut])
def my_favorites(user: CurrentUser, db: DB, page: int = Query(1, ge=1), page_size: int = Query(24, ge=1, le=100)):
    return crud_prompt.favorites_of(db, user, user, page, page_size)


# --- Clés API (jamais renvoyées en clair) -----------------------------------


@router.get("/me/api-keys", response_model=list[ApiKeyStatus])
def list_api_keys(user: CurrentUser) -> list[ApiKeyStatus]:
    return crud_user.api_key_statuses(user)


@router.put("/me/api-keys/{provider}", response_model=ApiKeyStatus)
def put_api_key(provider: Provider, data: ApiKeyIn, user: CurrentUser, db: DB) -> ApiKeyStatus:
    try:
        crud_user.set_api_key(db, user, provider, data.api_key)
    except EncryptionNotConfigured as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Le chiffrement des clés n'est pas configuré sur le serveur."
        ) from exc
    return next(s for s in crud_user.api_key_statuses(user) if s.provider == provider)


@router.delete("/me/api-keys/{provider}", status_code=status.HTTP_204_NO_CONTENT)
def delete_api_key(provider: Provider, user: CurrentUser, db: DB) -> Response:
    crud_user.delete_api_key(db, user, provider)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Profils publics ----------------------------------------------------------


@router.get("/{username}", response_model=UserPublic)
def read_user(username: str, db: DB) -> UserPublic:
    user = crud_user.get_by_username(db, username)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Utilisateur introuvable.")
    out = UserPublic.model_validate(user)
    for k, v in crud_user.stats(db, user).items():
        setattr(out, k, v)
    return out


@router.get("/{username}/prompts", response_model=Page[PromptOut])
def user_prompts(
    username: str,
    db: DB,
    viewer: OptionalUser,
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=100),
):
    return crud_prompt.search(db, viewer, author=username, sort="popular", page=page, page_size=page_size)
