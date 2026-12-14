from fastapi import APIRouter

from app.api.v1.endpoints import admin, auth, playground, prompts, requests, users

api_router = APIRouter()
for module in (auth, users, prompts, requests, playground, admin):
    api_router.include_router(module.router)
