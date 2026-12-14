from app.core.database import SessionLocal
from app.crud import user as crud_user
from tests.conftest import SAMPLE, register


def make_admin(username: str) -> None:
    with SessionLocal() as db:
        u = crud_user.get_by_username(db, username)
        u.is_admin = True
        db.commit()


def test_forum_flow(client):
    alice = register(client)
    bob = register(client, "bob")
    r = client.post(
        "/api/v1/requests",
        json={"title": "Prompt pour résumer un PDF ?", "body": "Je cherche un prompt pour résumer un long PDF."},
        headers=alice,
    )
    assert r.status_code == 201
    rid = r.json()["id"]
    assert client.post(f"/api/v1/requests/{rid}/replies", json={"content": "Essaie le prompt Synthèse."}, headers=bob).status_code == 201
    listing = client.get("/api/v1/requests").json()
    assert listing["total"] == 1 and listing["items"][0]["reply_count"] == 1
    assert client.patch(f"/api/v1/requests/{rid}", json={"status": "resolved"}, headers=bob).status_code == 403
    assert client.patch(f"/api/v1/requests/{rid}", json={"status": "resolved"}, headers=alice).json()["status"] == "resolved"
    assert client.get("/api/v1/requests", params={"status": "open"}).json()["total"] == 0


def test_admin_routes_protected_and_reports(client):
    alice = register(client)
    admin = register(client, "admin")
    p = client.post("/api/v1/prompts", json=SAMPLE, headers=alice).json()
    client.post(f"/api/v1/prompts/{p['id']}/report", json={"reason": "Spam"}, headers=admin)

    assert client.get("/api/v1/admin/stats", headers=alice).status_code == 403
    assert client.get("/api/v1/admin/stats").status_code == 401
    make_admin("admin")
    stats = client.get("/api/v1/admin/stats", headers=admin).json()
    assert stats["users"] == 2 and stats["published_prompts"] == 1 and stats["open_reports"] == 1

    reports = client.get("/api/v1/admin/reports", headers=admin).json()
    assert len(reports) == 1 and reports[0]["prompt"]["title"] == SAMPLE["title"]
    r = client.post(f"/api/v1/admin/reports/{reports[0]['id']}", json={"action": "unpublish"}, headers=admin)
    assert r.json()["status"] == "actioned"
    assert client.get(f"/api/v1/prompts/{p['id']}").status_code == 404

    users = client.get("/api/v1/admin/users", headers=admin).json()
    alice_id = next(u["id"] for u in users["items"] if u["username"] == "alice")
    assert client.patch(f"/api/v1/admin/users/{alice_id}", json={"is_active": False}, headers=admin).status_code == 200
    assert client.get("/api/v1/users/me", headers=alice).status_code == 401
