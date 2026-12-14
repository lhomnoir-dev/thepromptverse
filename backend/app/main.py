from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.database import SessionLocal


def ensure_first_admin() -> None:
    if not (settings.FIRST_ADMIN_EMAIL and settings.FIRST_ADMIN_PASSWORD):
        return
    from app.crud import user as crud_user
    from app.schemas.user import UserCreate

    with SessionLocal() as db:
        if crud_user.get_by_email(db, settings.FIRST_ADMIN_EMAIL):
            return
        crud_user.create(
            db,
            UserCreate(email=settings.FIRST_ADMIN_EMAIL, username="admin", password=settings.FIRST_ADMIN_PASSWORD),
            is_admin=True,
        )


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_first_admin()
    yield


app = FastAPI(title=settings.PROJECT_NAME, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["health"])
def health() -> dict:
    return {"status": "ok"}
