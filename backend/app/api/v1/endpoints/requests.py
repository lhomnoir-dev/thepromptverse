import math
import uuid
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.api.deps import DB, CurrentUser
from app.models import HelpRequest, RequestReply
from app.schemas.common import Page
from app.schemas.request import HelpRequestIn, HelpRequestOut, HelpRequestStatusIn, ReplyIn, ReplyOut
from app.services.moderation import moderate

router = APIRouter(prefix="/requests", tags=["forum"])


@router.get("", response_model=Page[HelpRequestOut])
def list_requests(
    db: DB,
    status_: Literal["open", "resolved", "all"] = Query("all", alias="status"),
    q: str | None = Query(None, max_length=200),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    stmt = select(HelpRequest)
    if status_ != "all":
        stmt = stmt.where(HelpRequest.status == status_)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(HelpRequest.title.ilike(like) | HelpRequest.body.ilike(like))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = list(
        db.scalars(
            stmt.order_by(HelpRequest.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        ).unique()
    )
    counts = dict(
        db.execute(
            select(RequestReply.request_id, func.count())
            .where(RequestReply.request_id.in_([i.id for i in items]))
            .group_by(RequestReply.request_id)
        ).all()
    )
    out = []
    for i in items:
        item = HelpRequestOut.model_validate(i)
        item.reply_count = counts.get(i.id, 0)
        out.append(item)
    return Page[HelpRequestOut](
        items=out,
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.post("", response_model=HelpRequestOut, status_code=status.HTTP_201_CREATED)
def create_request(data: HelpRequestIn, user: CurrentUser, db: DB) -> HelpRequest:
    verdict = moderate(data.title, data.body)
    if not verdict.approved:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, verdict.reason)
    req = HelpRequest(author_id=user.id, title=data.title.strip(), body=data.body.strip())
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


@router.get("/{request_id}", response_model=HelpRequestOut)
def read_request(request_id: uuid.UUID, db: DB) -> HelpRequest:
    req = db.get(HelpRequest, request_id)
    if req is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demande introuvable.")
    return req


@router.patch("/{request_id}", response_model=HelpRequestOut)
def update_request_status(
    request_id: uuid.UUID, data: HelpRequestStatusIn, user: CurrentUser, db: DB
) -> HelpRequest:
    req = db.get(HelpRequest, request_id)
    if req is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demande introuvable.")
    if req.author_id != user.id and not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Seul l'auteur peut changer le statut.")
    req.status = data.status
    db.commit()
    return req


@router.get("/{request_id}/replies", response_model=list[ReplyOut])
def list_replies(request_id: uuid.UUID, db: DB) -> list[RequestReply]:
    if db.get(HelpRequest, request_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demande introuvable.")
    return list(
        db.scalars(
            select(RequestReply).where(RequestReply.request_id == request_id).order_by(RequestReply.created_at)
        ).unique()
    )


@router.post("/{request_id}/replies", response_model=ReplyOut, status_code=status.HTTP_201_CREATED)
def add_reply(request_id: uuid.UUID, data: ReplyIn, user: CurrentUser, db: DB) -> RequestReply:
    if db.get(HelpRequest, request_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demande introuvable.")
    verdict = moderate(data.content)
    if not verdict.approved:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, verdict.reason)
    reply = RequestReply(request_id=request_id, author_id=user.id, content=data.content.strip())
    db.add(reply)
    db.commit()
    db.refresh(reply)
    return reply
