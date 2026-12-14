from tests.conftest import register


def test_register_login_refresh_me(client):
    headers = register(client)
    me = client.get("/api/v1/users/me", headers=headers).json()
    assert me["username"] == "alice" and me["email"] == "alice@exemple.fr" and me["is_admin"] is False
    assert "hashed_password" not in me and "api_keys" not in me

    r = client.post("/api/v1/auth/login", json={"email": "ALICE@exemple.fr", "password": "motdepasse"})
    assert r.status_code == 200
    tokens = r.json()
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 200
    # un access token ne sert pas de refresh token
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["access_token"]})
    assert r.status_code == 401


def test_register_conflicts_and_bad_login(client):
    register(client)
    r = client.post(
        "/api/v1/auth/register", json={"email": "alice@exemple.fr", "username": "bob", "password": "motdepasse"}
    )
    assert r.status_code == 409
    r = client.post("/api/v1/auth/login", json={"email": "alice@exemple.fr", "password": "mauvais"})
    assert r.status_code == 401
    assert client.get("/api/v1/users/me").status_code == 401


def test_api_keys_encrypted_and_never_returned(client):
    from app.core.database import SessionLocal
    from app.crud import user as crud_user

    headers = register(client)
    secret = "sk-test-1234567890abcdef3fA9"
    r = client.put("/api/v1/users/me/api-keys/openai", json={"api_key": secret}, headers=headers)
    assert r.status_code == 200
    body = r.json()
    assert body["configured"] is True and body["hint"].endswith("3fA9") and secret not in r.text

    listing = client.get("/api/v1/users/me/api-keys", headers=headers)
    assert secret not in listing.text
    assert {k["provider"]: k["configured"] for k in listing.json()} == {
        "openai": True,
        "anthropic": False,
        "gemini": False,
    }

    with SessionLocal() as db:
        user = crud_user.get_by_username(db, "alice")
        stored = user.api_keys["openai"]["cipher"]
        assert secret not in stored
        assert crud_user.get_decrypted_api_key(user, "openai") == secret

    assert client.delete("/api/v1/users/me/api-keys/openai", headers=headers).status_code == 204
    assert not client.get("/api/v1/users/me/api-keys", headers=headers).json()[0]["configured"]


def test_update_profile_and_password(client):
    headers = register(client)
    r = client.patch("/api/v1/users/me", json={"bio": "Prompts pour coder."}, headers=headers)
    assert r.json()["bio"] == "Prompts pour coder."
    r = client.post(
        "/api/v1/users/me/password",
        json={"current_password": "motdepasse", "new_password": "nouveaumdp"},
        headers=headers,
    )
    assert r.status_code == 204
    assert client.post("/api/v1/auth/login", json={"email": "alice@exemple.fr", "password": "nouveaumdp"}).status_code == 200
