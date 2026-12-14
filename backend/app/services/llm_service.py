"""Appels asynchrones aux fournisseurs LLM (OpenAI, Claude, Gemini) via httpx.

La clé API de l'utilisateur est déchiffrée juste avant l'appel, transmise dans
l'en-tête de la requête, puis oubliée. Elle n'apparaît jamais dans les logs ni
dans les messages d'erreur renvoyés au client.
"""

import json
from collections.abc import AsyncIterator
from dataclasses import dataclass

import httpx

from app.core.config import settings

PROVIDERS = ("openai", "anthropic", "gemini")
PROVIDER_LABELS = {"openai": "OpenAI", "anthropic": "Claude", "gemini": "Gemini"}

OPENAI_URL = "https://api.openai.com/v1/chat/completions"
ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:{method}"


class LLMError(Exception):
    """Erreur côté fournisseur, avec un message sûr à afficher."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass
class LLMRequest:
    provider: str
    api_key: str
    prompt: str
    model: str | None = None
    temperature: float = 0.7
    max_tokens: int = 4096

    @property
    def resolved_model(self) -> str:
        if self.model:
            return self.model
        return {
            "openai": settings.OPENAI_MODEL,
            "anthropic": settings.ANTHROPIC_MODEL,
            "gemini": settings.GEMINI_MODEL,
        }[self.provider]


def _build(req: LLMRequest, stream: bool) -> tuple[str, dict, dict]:
    model = req.resolved_model
    if req.provider == "openai":
        body = {
            "model": model,
            "messages": [{"role": "user", "content": req.prompt}],
            "temperature": req.temperature,
            "max_completion_tokens": req.max_tokens,
            "stream": stream,
        }
        headers = {"Authorization": f"Bearer {req.api_key}"}
        return OPENAI_URL, headers, body
    if req.provider == "anthropic":
        # Les modèles Claude actuels n'acceptent plus temperature/top_p : on ne l'envoie pas.
        body = {
            "model": model,
            "max_tokens": req.max_tokens,
            "messages": [{"role": "user", "content": req.prompt}],
            "stream": stream,
        }
        headers = {"x-api-key": req.api_key, "anthropic-version": "2023-06-01"}
        return ANTHROPIC_URL, headers, body
    if req.provider == "gemini":
        method = "streamGenerateContent?alt=sse" if stream else "generateContent"
        body = {
            "contents": [{"role": "user", "parts": [{"text": req.prompt}]}],
            "generationConfig": {"temperature": req.temperature, "maxOutputTokens": req.max_tokens},
        }
        headers = {"x-goog-api-key": req.api_key}
        return GEMINI_URL.format(model=model, method=method), headers, body
    raise LLMError("Fournisseur inconnu.", 400)


def _error_from_status(provider: str, status: int) -> LLMError:
    label = PROVIDER_LABELS.get(provider, provider)
    if status in (401, 403):
        return LLMError(f"Clé API {label} refusée par le fournisseur. Vérifiez-la dans vos paramètres.", 400)
    if status == 404:
        return LLMError(f"Modèle introuvable chez {label}.", 400)
    if status == 429:
        return LLMError(f"Limite de requêtes atteinte chez {label}. Réessayez plus tard.", 429)
    return LLMError(f"Impossible de joindre le fournisseur {label} (code {status}).", 502)


def _extract_text(provider: str, data: dict) -> str:
    if provider == "openai":
        choices = data.get("choices") or []
        return (choices[0].get("message", {}).get("content") or "") if choices else ""
    if provider == "anthropic":
        if data.get("stop_reason") == "refusal":
            raise LLMError("Claude a refusé de répondre à ce prompt.", 422)
        return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
    if provider == "gemini":
        out = []
        for cand in data.get("candidates") or []:
            for part in (cand.get("content") or {}).get("parts") or []:
                if "text" in part and not part.get("thought"):
                    out.append(part["text"])
        return "".join(out)
    return ""


def _delta(provider: str, event: dict) -> str:
    if provider == "openai":
        choices = event.get("choices") or []
        return (choices[0].get("delta", {}).get("content") or "") if choices else ""
    if provider == "anthropic":
        if event.get("type") == "content_block_delta":
            delta = event.get("delta") or {}
            if delta.get("type") == "text_delta":
                return delta.get("text", "")
        if event.get("type") == "message_delta" and (event.get("delta") or {}).get("stop_reason") == "refusal":
            raise LLMError("Claude a refusé de répondre à ce prompt.", 422)
        if event.get("type") == "error":
            raise LLMError("Le fournisseur Claude a renvoyé une erreur.", 502)
        return ""
    if provider == "gemini":
        return _extract_text("gemini", event)
    return ""


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=httpx.Timeout(settings.LLM_TIMEOUT_SECONDS, connect=10.0))


async def complete(req: LLMRequest) -> str:
    url, headers, body = _build(req, stream=False)
    try:
        async with _client() as client:
            resp = await client.post(url, headers=headers, json=body)
    except httpx.HTTPError as exc:
        raise LLMError(f"Impossible de joindre le fournisseur {PROVIDER_LABELS[req.provider]}.") from exc
    if resp.status_code >= 400:
        raise _error_from_status(req.provider, resp.status_code)
    return _extract_text(req.provider, resp.json())


async def stream(req: LLMRequest) -> AsyncIterator[str]:
    """Produit les fragments de texte au fil de l'eau."""
    url, headers, body = _build(req, stream=True)
    try:
        async with _client() as client, client.stream("POST", url, headers=headers, json=body) as resp:
            if resp.status_code >= 400:
                raise _error_from_status(req.provider, resp.status_code)
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if not payload or payload == "[DONE]":
                    continue
                try:
                    event = json.loads(payload)
                except json.JSONDecodeError:
                    continue
                text = _delta(req.provider, event)
                if text:
                    yield text
    except httpx.HTTPError as exc:
        raise LLMError(f"Impossible de joindre le fournisseur {PROVIDER_LABELS[req.provider]}.") from exc
