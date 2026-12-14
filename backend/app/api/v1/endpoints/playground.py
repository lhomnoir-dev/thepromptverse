import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse

from app.api.deps import CurrentUser
from app.core.config import settings
from app.crud import user as crud_user
from app.models import User
from app.schemas.playground import PlaygroundIn, PlaygroundOut
from app.services import llm_service
from app.services.llm_service import PROVIDER_LABELS, LLMError, LLMRequest
from app.services.rate_limit import playground_limiter

router = APIRouter(prefix="/playground", tags=["playground"])


def _prepare(data: PlaygroundIn, user: User) -> LLMRequest:
    api_key = crud_user.get_decrypted_api_key(user, data.provider)
    if not api_key:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Aucune clé API {PROVIDER_LABELS[data.provider]} enregistrée. Ajoutez-la dans vos paramètres.",
        )
    if not playground_limiter.hit(
        str(user.id), settings.PLAYGROUND_RATE_LIMIT, settings.PLAYGROUND_RATE_WINDOW_SECONDS
    ):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop d'exécutions. Réessayez dans un moment.")
    return LLMRequest(
        provider=data.provider,
        api_key=api_key,
        prompt=data.prompt,
        model=data.model,
        temperature=data.temperature,
        max_tokens=data.max_tokens,
    )


@router.post("/run", response_model=PlaygroundOut)
async def run(data: PlaygroundIn, user: CurrentUser) -> PlaygroundOut:
    req = _prepare(data, user)
    try:
        output = await llm_service.complete(req)
    except LLMError as exc:
        raise HTTPException(exc.status_code, exc.message) from None
    return PlaygroundOut(provider=data.provider, model=req.resolved_model, output=output)


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("/stream")
async def stream(data: PlaygroundIn, user: CurrentUser) -> StreamingResponse:
    """Réponse en Server-Sent Events : `start`, puis des `delta`, puis `done` (ou `error`)."""
    req = _prepare(data, user)

    async def events() -> AsyncIterator[str]:
        yield _sse("start", {"provider": data.provider, "model": req.resolved_model})
        try:
            async for chunk in llm_service.stream(req):
                yield _sse("delta", {"text": chunk})
        except LLMError as exc:
            yield _sse("error", {"detail": exc.message})
            return
        yield _sse("done", {})

    return StreamingResponse(
        events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )
