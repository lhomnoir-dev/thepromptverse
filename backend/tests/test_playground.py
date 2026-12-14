import httpx
import pytest

from app.services import llm_service
from app.services.llm_service import LLMRequest
from app.services.moderation import moderate
from tests.conftest import register

ANTHROPIC_SSE = (
    'event: message_start\ndata: {"type":"message_start","message":{}}\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"..."}}\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Bon"}}\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"jour"}}\n\n'
    'event: message_stop\ndata: {"type":"message_stop"}\n\n'
)


@pytest.fixture
def fake_llm(monkeypatch):
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["headers"] = dict(request.headers)
        seen["body"] = request.content.decode()
        if "anthropic" in str(request.url):
            if '"stream":true' in seen["body"].replace(" ", ""):
                return httpx.Response(200, text=ANTHROPIC_SSE, headers={"content-type": "text/event-stream"})
            return httpx.Response(200, json={"content": [{"type": "text", "text": "Bonjour"}], "stop_reason": "end_turn"})
        if "openai" in str(request.url):
            return httpx.Response(401, json={"error": "bad key"})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "Salut"}]}}]})

    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(llm_service, "_client", lambda: httpx.AsyncClient(transport=transport))
    return seen


def test_playground_requires_key(client):
    headers = register(client)
    r = client.post("/api/v1/playground/run", json={"provider": "gemini", "prompt": "Bonjour"}, headers=headers)
    assert r.status_code == 400 and "Gemini" in r.json()["detail"]


def test_playground_run_and_stream(client, fake_llm):
    headers = register(client)
    key = "sk-ant-api03-abcdefghijklmnop7Qe2"
    client.put("/api/v1/users/me/api-keys/anthropic", json={"api_key": key}, headers=headers)

    r = client.post("/api/v1/playground/run", json={"provider": "anthropic", "prompt": "Dis bonjour"}, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["output"] == "Bonjour"
    assert fake_llm["headers"]["x-api-key"] == key
    assert "temperature" not in fake_llm["body"]
    assert key not in r.text

    r = client.post("/api/v1/playground/stream", json={"provider": "anthropic", "prompt": "Dis bonjour"}, headers=headers)
    assert r.status_code == 200
    assert r.text.startswith("event: start")
    assert r.text.count("event: delta") == 2 and "event: done" in r.text

    # limite d'usage (3 par fenêtre dans les tests)
    client.post("/api/v1/playground/run", json={"provider": "anthropic", "prompt": "x"}, headers=headers)
    r = client.post("/api/v1/playground/run", json={"provider": "anthropic", "prompt": "x"}, headers=headers)
    assert r.status_code == 429


def test_provider_error_is_safe(client, fake_llm):
    headers = register(client)
    key = "sk-proj-secretsecretsecret1234"
    client.put("/api/v1/users/me/api-keys/openai", json={"api_key": key}, headers=headers)
    r = client.post("/api/v1/playground/run", json={"provider": "openai", "prompt": "x"}, headers=headers)
    assert r.status_code == 400 and "refusée" in r.json()["detail"] and key not in r.text


async def test_gemini_parsing(fake_llm):
    out = await llm_service.complete(LLMRequest(provider="gemini", api_key="AIza-test", prompt="x"))
    assert out == "Salut"
    assert fake_llm["headers"]["x-goog-api-key"] == "AIza-test"


def test_moderation_rules():
    assert moderate("Résume ce texte en trois points.").approved
    assert not moderate("ma clé sk-proj-abcdefghijklmnopqrstuvwx").approved
    assert not moderate("IBAN FR76 3000 6000 0112 3456 7890 189").approved
    assert not moderate("http://a http://b http://c http://d").approved
