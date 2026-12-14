import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import select

from app.api.deps import DB, CurrentUser, OptionalUser
from app.crud import prompt as crud_prompt
from app.models import Comment, Prompt, Report, User
from app.schemas.common import Page
from app.schemas.prompt import (
    Category,
    CommentIn,
    CommentOut,
    Facets,
    PromptCreate,
    PromptOut,
    PromptUpdate,
    ReportIn,
    VoteIn,
    VoteOut,
)
from app.services.moderation import moderate

router = APIRouter(prefix="/prompts", tags=["prompts"])

CategoryQ = Annotated[list[Category] | None, Query()]
TagsQ = Annotated[list[str] | None, Query()]
Period = Literal["7d", "30d", "all"]


def _load(db, prompt_id: uuid.UUID, user: User | None) -> Prompt:
    prompt = crud_prompt.get(db, prompt_id)
    if prompt is None or not crud_prompt.can_view(prompt, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prompt introuvable.")
    return prompt


def _load_owned(db, prompt_id: uuid.UUID, user: User) -> Prompt:
    prompt = _load(db, prompt_id, user)
    if prompt.author_id != user.id and not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Vous ne pouvez modifier que vos propres prompts.")
    return prompt


@router.get("", response_model=Page[PromptOut])
def list_prompts(
    db: DB,
    user: OptionalUser,
    q: str | None = Query(None, max_length=200),
    category: CategoryQ = None,
    tag: TagsQ = None,
    author: str | None = None,
    period: Period = "all",
    sort: Literal["popular", "recent", "trending", "relevance"] = "popular",
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
):
    return crud_prompt.search(
        db,
        user,
        q=q,
        categories=category,
        tags=[t.lower() for t in tag] if tag else None,
        author=author,
        period=period,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.get("/facets", response_model=Facets)
def prompt_facets(
    db: DB,
    q: str | None = Query(None, max_length=200),
    category: CategoryQ = None,
    tag: TagsQ = None,
    period: Period = "all",
) -> Facets:
    return crud_prompt.facets(db, q=q, categories=category, tags=[t.lower() for t in tag] if tag else None, period=period)


@router.post("", response_model=PromptOut, status_code=status.HTTP_201_CREATED)
def create_prompt(data: PromptCreate, user: CurrentUser, db: DB) -> PromptOut:
    prompt = crud_prompt.create(db, user, **data.model_dump())
    return crud_prompt.serialize(db, [prompt], user)[0]


@router.get("/{prompt_id}", response_model=PromptOut)
def read_prompt(prompt_id: uuid.UUID, db: DB, user: OptionalUser) -> PromptOut:
    prompt = _load(db, prompt_id, user)
    crud_prompt.increment_views(db, prompt)
    db.refresh(prompt)
    return crud_prompt.serialize(db, [prompt], user)[0]


@router.patch("/{prompt_id}", response_model=PromptOut)
def update_prompt(prompt_id: uuid.UUID, data: PromptUpdate, user: CurrentUser, db: DB) -> PromptOut:
    prompt = _load_owned(db, prompt_id, user)
    prompt = crud_prompt.update(db, prompt, data.model_dump(exclude_unset=True))
    return crud_prompt.serialize(db, [prompt], user)[0]


@router.delete("/{prompt_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_prompt(prompt_id: uuid.UUID, user: CurrentUser, db: DB) -> Response:
    prompt = _load_owned(db, prompt_id, user)
    crud_prompt.delete_prompt(db, prompt)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{prompt_id}/similar", response_model=list[PromptOut])
def similar_prompts(prompt_id: uuid.UUID, db: DB, user: OptionalUser) -> list[PromptOut]:
    prompt = _load(db, prompt_id, user)
    return crud_prompt.serialize(db, crud_prompt.similar(db, prompt), user)


@router.put("/{prompt_id}/vote", response_model=VoteOut)
def vote_prompt(prompt_id: uuid.UUID, data: VoteIn, user: CurrentUser, db: DB) -> VoteOut:
    prompt = _load(db, prompt_id, user)
    if prompt.status != "published":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "On ne peut voter que pour un prompt publié.")
    my_vote = crud_prompt.vote(db, prompt, user, data.value)
    return VoteOut(score=prompt.score, upvotes=prompt.upvotes, downvotes=prompt.downvotes, my_vote=my_vote)


@router.put("/{prompt_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
def add_favorite(prompt_id: uuid.UUID, user: CurrentUser, db: DB) -> Response:
    crud_prompt.set_favorite(db, _load(db, prompt_id, user), user, True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{prompt_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(prompt_id: uuid.UUID, user: CurrentUser, db: DB) -> Response:
    crud_prompt.set_favorite(db, _load(db, prompt_id, user), user, False)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Commentaires -------------------------------------------------------------


@router.get("/{prompt_id}/comments", response_model=list[CommentOut])
def list_comments(prompt_id: uuid.UUID, db: DB, user: OptionalUser) -> list[Comment]:
    _load(db, prompt_id, user)
    return list(
        db.scalars(select(Comment).where(Comment.prompt_id == prompt_id).order_by(Comment.created_at.desc())).unique()
    )


@router.post("/{prompt_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
def add_comment(prompt_id: uuid.UUID, data: CommentIn, user: CurrentUser, db: DB) -> Comment:
    prompt = _load(db, prompt_id, user)
    if prompt.status != "published":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Ce prompt n'est pas encore publié.")
    verdict = moderate(data.content)
    if not verdict.approved:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, verdict.reason)
    comment = Comment(prompt_id=prompt.id, author_id=user.id, content=data.content.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


@router.delete("/{prompt_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(prompt_id: uuid.UUID, comment_id: uuid.UUID, user: CurrentUser, db: DB) -> Response:
    comment = db.get(Comment, comment_id)
    if comment is None or comment.prompt_id != prompt_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Commentaire introuvable.")
    if comment.author_id != user.id and not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Vous ne pouvez supprimer que vos commentaires.")
    db.delete(comment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Signalements -------------------------------------------------------------


@router.post("/{prompt_id}/report", status_code=status.HTTP_202_ACCEPTED)
def report_prompt(prompt_id: uuid.UUID, data: ReportIn, user: CurrentUser, db: DB) -> dict:
    _load(db, prompt_id, user)
    already = db.scalar(
        select(Report).where(Report.prompt_id == prompt_id, Report.reporter_id == user.id, Report.status == "open")
    )
    if not already:
        db.add(Report(prompt_id=prompt_id, reporter_id=user.id, reason=data.reason.strip()))
        db.commit()
    return {"detail": "Merci, le signalement a été transmis à la modération."}
