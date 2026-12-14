from tests.conftest import SAMPLE, register


def create(client, headers, **over):
    r = client.post("/api/v1/prompts", json={**SAMPLE, **over}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def test_create_normalizes_tags_and_publishes(client):
    headers = register(client)
    p = create(client, headers)
    assert p["status"] == "published"
    assert p["tags"] == ["notes", "réunion"]
    assert p["author"]["username"] == "alice"


def test_moderation_rejects_personal_data(client):
    headers = register(client)
    p = create(client, headers, content="Écris à jean.dupont@exemple.fr pour lui demander un rendez-vous.")
    assert p["status"] == "rejected" and "e-mail" in p["moderation_reason"]
    # invisible pour les autres
    assert client.get(f"/api/v1/prompts/{p['id']}").status_code == 404
    assert client.get(f"/api/v1/prompts/{p['id']}", headers=headers).status_code == 200
    # corrigé, il est publié
    r = client.patch(f"/api/v1/prompts/{p['id']}", json={"content": "Écris un e-mail poli pour demander un rendez-vous."}, headers=headers)
    assert r.json()["status"] == "published"


def test_drafts_are_private(client):
    headers = register(client)
    p = create(client, headers, draft=True)
    assert p["status"] == "draft"
    assert client.get("/api/v1/prompts").json()["total"] == 0
    mine = client.get("/api/v1/users/me/prompts", headers=headers).json()
    assert mine["total"] == 1


def test_only_author_can_edit_or_delete(client):
    alice = register(client)
    bob = register(client, "bob")
    p = create(client, alice)
    assert client.patch(f"/api/v1/prompts/{p['id']}", json={"title": "Piraté !!"}, headers=bob).status_code == 403
    assert client.delete(f"/api/v1/prompts/{p['id']}", headers=bob).status_code == 403
    assert client.delete(f"/api/v1/prompts/{p['id']}", headers=alice).status_code == 204


def test_votes_unique_and_score_recomputed(client):
    alice = register(client)
    bob = register(client, "bob")
    carol = register(client, "carol")
    p = create(client, alice)
    url = f"/api/v1/prompts/{p['id']}/vote"
    assert client.put(url, json={"value": 1}, headers=bob).json() == {"score": 1, "upvotes": 1, "downvotes": 0, "my_vote": 1}
    # revoter ne compte pas double
    assert client.put(url, json={"value": 1}, headers=bob).json()["score"] == 1
    assert client.put(url, json={"value": -1}, headers=carol).json()["score"] == 0
    assert client.put(url, json={"value": -1}, headers=bob).json()["score"] == -2
    assert client.put(url, json={"value": 0}, headers=bob).json()["score"] == -1
    detail = client.get(f"/api/v1/prompts/{p['id']}", headers=carol).json()
    assert detail["my_vote"] == -1 and detail["score"] == -1
    assert client.put(url, json={"value": 1}).status_code == 401


def test_search_filters_and_sorts(client):
    alice = register(client)
    bob = register(client, "bob")
    a = create(client, alice)
    b = create(
        client,
        alice,
        title="Revue de code Python",
        description="Analyse une fonction",
        content="Tu es un développeur Python senior. Code : {{code}}",
        category="code",
        tags=["python", "review"],
    )
    client.put(f"/api/v1/prompts/{b['id']}/vote", json={"value": 1}, headers=bob)

    def ids(**params):
        return [p["id"] for p in client.get("/api/v1/prompts", params=params).json()["items"]]

    assert ids() == [b["id"], a["id"]]  # populaires
    assert ids(sort="recent") == [b["id"], a["id"]]
    assert ids(sort="trending")[0] == b["id"]
    assert ids(q="python") == [b["id"]]
    assert ids(q="Réunion") == [a["id"]]  # correspond au tag « réunion »
    assert ids(category="code") == [b["id"]]
    assert ids(category=["code", "productivite"], sort="recent") == [b["id"], a["id"]]
    assert ids(tag="notes") == [a["id"]]
    assert ids(author="alice", q="analyse") == [b["id"]]

    facets = client.get("/api/v1/prompts/facets").json()
    assert {f["name"]: f["count"] for f in facets["categories"]} == {"code": 1, "productivite": 1}
    assert {"python", "notes"} <= {t["name"] for t in facets["tags"]}


def test_pagination(client):
    alice = register(client)
    for i in range(5):
        create(client, alice, title=f"Prompt numéro {i}")
    r = client.get("/api/v1/prompts", params={"page_size": 2, "page": 3}).json()
    assert r["total"] == 5 and r["pages"] == 3 and len(r["items"]) == 1


def test_comments_favorites_report_and_similar(client):
    alice = register(client)
    bob = register(client, "bob")
    p = create(client, alice)
    q = create(client, alice, title="Compte rendu client", tags=["réunion"])
    url = f"/api/v1/prompts/{p['id']}"

    c = client.post(f"{url}/comments", json={"content": "Super utile !"}, headers=bob)
    assert c.status_code == 201
    assert client.post(f"{url}/comments", json={"content": "Appelle-moi au 06 12 34 56 78"}, headers=bob).status_code == 422
    comments = client.get(f"{url}/comments").json()
    assert [x["content"] for x in comments] == ["Super utile !"]
    assert client.get(url).json()["comment_count"] == 1
    assert client.delete(f"{url}/comments/{c.json()['id']}", headers=alice).status_code == 403
    assert client.delete(f"{url}/comments/{c.json()['id']}", headers=bob).status_code == 204

    assert client.put(f"{url}/favorite", headers=bob).status_code == 204
    favs = client.get("/api/v1/users/me/favorites", headers=bob).json()
    assert [x["id"] for x in favs["items"]] == [p["id"]] and favs["items"][0]["is_favorite"]
    assert client.get("/api/v1/users/me", headers=bob).json()["favorite_count"] == 1

    assert client.post(f"{url}/report", json={"reason": "Contenu trompeur"}, headers=bob).status_code == 202
    assert [x["id"] for x in client.get(f"{url}/similar").json()] == [q["id"]]


def test_public_profile_stats(client):
    alice = register(client)
    bob = register(client, "bob")
    p = create(client, alice)
    client.put(f"/api/v1/prompts/{p['id']}/vote", json={"value": 1}, headers=bob)
    prof = client.get("/api/v1/users/alice").json()
    assert prof["prompt_count"] == 1 and prof["votes_received"] == 1 and "email" not in prof
    assert client.get("/api/v1/users/alice/prompts").json()["total"] == 1
    assert client.get("/api/v1/users/personne").status_code == 404


def test_votes_and_views_do_not_bump_updated_at(client):
    alice = register(client)
    bob = register(client, "bob")
    p = create(client, alice)
    client.put(f"/api/v1/prompts/{p['id']}/vote", json={"value": 1}, headers=bob)
    after = client.get(f"/api/v1/prompts/{p['id']}").json()
    assert after["updated_at"] == p["updated_at"] and after["views"] == 1 and after["score"] == 1
