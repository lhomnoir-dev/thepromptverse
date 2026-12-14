import math
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import Select, and_, case, exists, func, or_, select
from sqlalchemy import update as sql_update
from sqlalchemy.orm import Session

from app.models import Comment, Favorite, Prompt, Tag, User, Vote, prompt_tags
from app.models.prompt import PromptStatus
from app.schemas.common import Page
from app.schemas.prompt import FacetCount, Facets, PromptOut
from app.services.moderation import moderate

Sort = Literal["popular", "recent", "trending", "relevance"]
Period = Literal["7d", "30d", "all"]
TRENDING_WINDOW = timedelta(days=7)


# --- Écriture ---------------------------------------------------------------


def _get_or_create_tags(db: Session, names: list[str]) -> list[Tag]:
    if not names:
        return []
    existing = {t.name: t for t in db.scalars(select(Tag).where(Tag.name.in_(names)))}
    tags = []
    for name in names:
        tag = existing.get(name)
        if tag is None:
            tag = Tag(name=name)
            db.add(tag)
        tags.append(tag)
    return tags


def _apply_moderation(prompt: Prompt, draft: bool) -> None:
    if draft:
        prompt.status = PromptStatus.DRAFT
        prompt.moderation_reason = None
        return
    prompt.status = PromptStatus.PENDING
    result = moderate(prompt.title, prompt.description, prompt.content, " ".join(t.name for t in prompt.tags))
    prompt.status = PromptStatus.PUBLISHED if result.approved else PromptStatus.REJECTED
    prompt.moderation_reason = result.reason


def create(db: Session, author: User, *, title, description, content, category, tags, draft) -> Prompt:
    prompt = Prompt(
        author_id=author.id,
        title=title,
        description=description,
        content=content,
        category=category,
        tags=_get_or_create_tags(db, tags),
    )
    _apply_moderation(prompt, draft)
    db.add(prompt)
    db.commit()
    db.refresh(prompt)
    return prompt


def update(db: Session, prompt: Prompt, changes: dict) -> Prompt:
    draft = changes.pop("draft", None)
    tags = changes.pop("tags", None)
    for key, value in changes.items():
        setattr(prompt, key, value)
    if tags is not None:
        prompt.tags = _get_or_create_tags(db, tags)
    if draft is None:
        draft = prompt.status == PromptStatus.DRAFT
    _apply_moderation(prompt, draft)
    db.commit()
    db.refresh(prompt)
    return prompt


def delete_prompt(db: Session, prompt: Prompt) -> None:
    db.delete(prompt)
    db.commit()


def get(db: Session, prompt_id: uuid.UUID) -> Prompt | None:
    return db.get(Prompt, prompt_id)


def can_view(prompt: Prompt, user: User | None) -> bool:
    if prompt.status == PromptStatus.PUBLISHED:
        return True
    return bool(user and (user.id == prompt.author_id or user.is_admin))


def increment_views(db: Session, prompt: Prompt) -> None:
    # updated_at est repris tel quel : une vue ou un vote n'est pas une modification du prompt.
    db.execute(
        sql_update(Prompt)
        .where(Prompt.id == prompt.id)
        .values(views=Prompt.views + 1, updated_at=Prompt.updated_at)
    )
    db.commit()


# --- Votes ------------------------------------------------------------------


def vote(db: Session, prompt: Prompt, user: User, value: int) -> int:
    """Enregistre (ou retire si value == 0) le vote, puis recalcule le score."""
    existing = db.scalar(select(Vote).where(Vote.user_id == user.id, Vote.prompt_id == prompt.id))
    if value == 0:
        if existing:
            db.delete(existing)
    elif existing:
        existing.value = value
    else:
        db.add(Vote(user_id=user.id, prompt_id=prompt.id, value=value))
    db.flush()
    up, down = db.execute(
        select(
            func.coalesce(func.sum(case((Vote.value > 0, 1), else_=0)), 0),
            func.coalesce(func.sum(case((Vote.value < 0, 1), else_=0)), 0),
        ).where(Vote.prompt_id == prompt.id)
    ).one()
    db.execute(
        sql_update(Prompt)
        .where(Prompt.id == prompt.id)
        .values(upvotes=int(up), downvotes=int(down), score=int(up) - int(down), updated_at=Prompt.updated_at)
    )
    db.commit()
    db.refresh(prompt)
    return value


# --- Favoris ----------------------------------------------------------------


def set_favorite(db: Session, prompt: Prompt, user: User, on: bool) -> None:
    fav = db.get(Favorite, (user.id, prompt.id))
    if on and not fav:
        db.add(Favorite(user_id=user.id, prompt_id=prompt.id))
    elif not on and fav:
        db.delete(fav)
    db.commit()


# --- Lecture ----------------------------------------------------------------


def serialize(db: Session, prompts: list[Prompt], user: User | None) -> list[PromptOut]:
    if not prompts:
        return []
    ids = [p.id for p in prompts]
    counts = dict(
        db.execute(
            select(Comment.prompt_id, func.count()).where(Comment.prompt_id.in_(ids)).group_by(Comment.prompt_id)
        ).all()
    )
    my_votes: dict = {}
    favs: set = set()
    if user:
        my_votes = dict(
            db.execute(select(Vote.prompt_id, Vote.value).where(Vote.user_id == user.id, Vote.prompt_id.in_(ids))).all()
        )
        favs = set(db.scalars(select(Favorite.prompt_id).where(Favorite.user_id == user.id, Favorite.prompt_id.in_(ids))))
    out = []
    for p in prompts:
        item = PromptOut.model_validate(p)
        item.comment_count = counts.get(p.id, 0)
        item.my_vote = my_votes.get(p.id, 0)
        item.is_favorite = p.id in favs
        out.append(item)
    return out


def _filtered(
    *,
    q: str | None,
    categories: list[str] | None,
    tags: list[str] | None,
    author: str | None,
    period: Period,
    statuses: tuple[str, ...] = (PromptStatus.PUBLISHED,),
) -> Select:
    stmt = select(Prompt).join(Prompt.author).where(Prompt.status.in_(statuses))
    if q:
        like = f"%{q.strip()}%"
        tag_match = exists().where(
            and_(prompt_tags.c.prompt_id == Prompt.id, prompt_tags.c.tag_id == Tag.id, Tag.name.ilike(like))
        )
        stmt = stmt.where(
            or_(
                Prompt.title.ilike(like),
                Prompt.description.ilike(like),
                Prompt.content.ilike(like),
                User.username.ilike(like),
                tag_match,
            )
        )
    if categories:
        stmt = stmt.where(Prompt.category.in_(categories))
    if tags:
        for tag in tags:
            stmt = stmt.where(
                exists().where(
                    and_(prompt_tags.c.prompt_id == Prompt.id, prompt_tags.c.tag_id == Tag.id, Tag.name == tag)
                )
            )
    if author:
        stmt = stmt.where(func.lower(User.username) == author.lower())
    if period != "all":
        days = 7 if period == "7d" else 30
        stmt = stmt.where(Prompt.created_at >= datetime.now(UTC) - timedelta(days=days))
    return stmt


def search(
    db: Session,
    user: User | None,
    *,
    q: str | None = None,
    categories: list[str] | None = None,
    tags: list[str] | None = None,
    author: str | None = None,
    period: Period = "all",
    sort: Sort = "popular",
    page: int = 1,
    page_size: int = 12,
    statuses: tuple[str, ...] = (PromptStatus.PUBLISHED,),
) -> Page[PromptOut]:
    base = _filtered(q=q, categories=categories, tags=tags, author=author, period=period, statuses=statuses)
    total = db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0

    stmt = base
    if sort == "recent":
        stmt = stmt.order_by(Prompt.created_at.desc())
    elif sort == "trending":
        recent_votes = (
            select(Vote.prompt_id, func.sum(Vote.value).label("recent"))
            .where(Vote.created_at >= datetime.now(UTC) - TRENDING_WINDOW)
            .group_by(Vote.prompt_id)
            .subquery()
        )
        stmt = stmt.outerjoin(recent_votes, recent_votes.c.prompt_id == Prompt.id).order_by(
            func.coalesce(recent_votes.c.recent, 0).desc(), Prompt.created_at.desc()
        )
    elif sort == "relevance" and q:
        like = f"%{q.strip()}%"
        stmt = stmt.order_by(case((Prompt.title.ilike(like), 0), else_=1), Prompt.score.desc())
    else:
        stmt = stmt.order_by(Prompt.score.desc(), Prompt.created_at.desc())

    prompts = list(db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique())
    return Page[PromptOut](
        items=serialize(db, prompts, user),
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


def facets(
    db: Session, *, q: str | None, categories: list[str] | None, tags: list[str] | None, period: Period
) -> Facets:
    # Les comptes par catégorie ignorent le filtre de catégorie (pour pouvoir en cocher plusieurs).
    cat_base = _filtered(q=q, categories=None, tags=tags, author=None, period=period).subquery()
    cat_rows = db.execute(
        select(cat_base.c.category, func.count()).group_by(cat_base.c.category).order_by(func.count().desc())
    ).all()
    tag_base = _filtered(q=q, categories=categories, tags=None, author=None, period=period).subquery()
    tag_rows = db.execute(
        select(Tag.name, func.count())
        .join(prompt_tags, prompt_tags.c.tag_id == Tag.id)
        .join(tag_base, tag_base.c.id == prompt_tags.c.prompt_id)
        .group_by(Tag.name)
        .order_by(func.count().desc(), Tag.name)
        .limit(20)
    ).all()
    return Facets(
        categories=[FacetCount(name=c, count=n) for c, n in cat_rows],
        tags=[FacetCount(name=t, count=n) for t, n in tag_rows],
    )


def similar(db: Session, prompt: Prompt, limit: int = 3) -> list[Prompt]:
    tag_ids = [t.id for t in prompt.tags]
    shared = (
        select(func.count())
        .select_from(prompt_tags)
        .where(prompt_tags.c.prompt_id == Prompt.id, prompt_tags.c.tag_id.in_(tag_ids or [-1]))
        .scalar_subquery()
    )
    stmt = (
        select(Prompt)
        .where(Prompt.status == PromptStatus.PUBLISHED, Prompt.id != prompt.id)
        .where(or_(Prompt.category == prompt.category, shared > 0))
        .order_by(shared.desc(), Prompt.score.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt).unique())


def favorites_of(db: Session, user: User, viewer: User | None, page: int, page_size: int) -> Page[PromptOut]:
    base = (
        select(Prompt)
        .join(Favorite, Favorite.prompt_id == Prompt.id)
        .where(Favorite.user_id == user.id, Prompt.status == PromptStatus.PUBLISHED)
    )
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    prompts = list(
        db.scalars(base.order_by(Favorite.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).unique()
    )
    return Page[PromptOut](
        items=serialize(db, prompts, viewer),
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )

