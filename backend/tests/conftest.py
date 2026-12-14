import os

from cryptography.fernet import Fernet

# Par défaut SQLite en mémoire ; TEST_DATABASE_URL permet de lancer la suite sur PostgreSQL.
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite://")
os.environ["FERNET_KEY"] = Fernet.generate_key().decode()
os.environ["JWT_SECRET_KEY"] = "test-secret"
os.environ["PLAYGROUND_RATE_LIMIT"] = "3"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import app.models  # noqa: E402,F401
from app.core.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.rate_limit import playground_limiter  # noqa: E402


@pytest.fixture(autouse=True)
def _db():
    Base.metadata.create_all(engine)
    playground_limiter.reset()
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def register(client, username="alice", email=None, password="motdepasse"):
    r = client.post(
        "/api/v1/auth/register",
        json={"email": email or f"{username}@exemple.fr", "username": username, "password": password},
    )
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


SAMPLE = {
    "title": "Résumé de réunion en actions",
    "description": "Extrait décisions et actions d'une transcription.",
    "content": "Tu es un assistant de prise de notes. Transcription : {{transcription}}",
    "category": "productivite",
    "tags": ["#Réunion", "notes", "notes"],
}
