from fastapi import APIRouter, HTTPException, status

from app.api.deps import DB
from app.core.security import create_token, decode_token
from app.crud import user as crud_user
from app.schemas.auth import LoginIn, RefreshIn, TokenPair
from app.schemas.user import UserCreate

router = APIRouter(prefix="/auth", tags=["auth"])


def _tokens(user_id) -> TokenPair:
    return TokenPair(access_token=create_token(user_id, "access"), refresh_token=create_token(user_id, "refresh"))


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: DB) -> TokenPair:
    if crud_user.get_by_email(db, data.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Un compte existe déjà avec cette adresse e-mail.")
    if crud_user.get_by_username(db, data.username):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce nom d'utilisateur est déjà pris.")
    user = crud_user.create(db, data)
    return _tokens(user.id)


@router.post("/login", response_model=TokenPair)
def login(data: LoginIn, db: DB) -> TokenPair:
    user = crud_user.authenticate(db, data.email, data.password)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou mot de passe incorrect.")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Ce compte a été désactivé.")
    return _tokens(user.id)


@router.post("/refresh", response_model=TokenPair)
def refresh(data: RefreshIn, db: DB) -> TokenPair:
    user_id = decode_token(data.refresh_token, "refresh")
    user = crud_user.get(db, user_id) if user_id else None
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expirée, reconnectez-vous.")
    return _tokens(user.id)
