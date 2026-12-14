import math
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.api.deps import DB, CurrentAdmin
from app.models import Comment, HelpRequest, Prompt, Report, User, Vote
from app.models.prompt import PromptStatus
from app.schemas.admin import AdminUserOut, AdminUserUpdate, ReportAction, ReportOut, Stats
from app.schemas.common import Page

router = APIRouter(prefix="/admin", tags=["admin"])


def _count(db, model, *where) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*where)) or 0


@router.get("/stats", response_model=Stats)
def stats(_: CurrentAdmin, db: DB) -> Stats:
    week = datetime.now(UTC) - timedelta(days=7)
    return Stats(
        users=_count(db, User),
        prompts=_count(db, Prompt),
        published_prompts=_count(db, Prompt, Prompt.status == PromptStatus.PUBLISHED),
        pending_prompts=_count(db, Prompt, Prompt.status == PromptStatus.PENDING),
        rejected_prompts=_count(db, Prompt, Prompt.status == PromptStatus.REJECTED),
        votes=_count(db, Vote),
        comments=_count(db, Comment),
        open_requests=_count(db, HelpRequest, HelpRequest.status == "open"),
        open_reports=_count(db, Report, Report.status == "open"),
        new_users_7d=_count(db, User, User.created_at >= week),
        new_prompts_7d=_count(db, Prompt, Prompt.created_at >= week),
    )


@router.get("/reports", response_model=list[ReportOut])
def list_reports(
    _: CurrentAdmin, db: DB, status_: Literal["open", "dismissed", "actioned", "all"] = Query("open", alias="status")
) -> list[Report]:
    stmt = select(Report).order_by(Report.created_at.desc())
    if status_ != "all":
        stmt = stmt.where(Report.status == status_)
    return list(db.scalars(stmt.limit(200)).unique())


@router.post("/reports/{report_id}", response_model=ReportOut | None)
def handle_report(report_id: uuid.UUID, data: ReportAction, _: CurrentAdmin, db: DB):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Signalement introuvable.")
    if data.action == "dismiss":
        report.status = "dismissed"
    elif data.action == "unpublish":
        report.prompt.status = PromptStatus.REJECTED
        report.prompt.moderation_reason = "Retiré par la modération après signalement."
        for r in db.scalars(select(Report).where(Report.prompt_id == report.prompt_id, Report.status == "open")):
            r.status = "actioned"
    else:  # delete : les signalements partent avec le prompt (cascade)
        db.delete(report.prompt)
        db.commit()
        return None
    db.commit()
    db.refresh(report)
    return report


@router.get("/users", response_model=Page[AdminUserOut])
def list_users(
    _: CurrentAdmin,
    db: DB,
    q: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
):
    stmt = select(User)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(User.username.ilike(like) | User.email.ilike(like))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    users = db.scalars(stmt.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size))
    return Page[AdminUserOut](
        items=[AdminUserOut.model_validate(u) for u in users],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.patch("/users/{user_id}", response_model=AdminUserOut)
def update_user(user_id: uuid.UUID, data: AdminUserUpdate, admin: CurrentAdmin, db: DB) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Utilisateur introuvable.")
    if user.id == admin.id and (data.is_admin is False or data.is_active is False):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Vous ne pouvez pas retirer vos propres droits.")
    if data.is_active is not None:
        user.is_active = data.is_active
    if data.is_admin is not None:
        user.is_admin = data.is_admin
    db.commit()
    return user
