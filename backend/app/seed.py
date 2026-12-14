"""Données de démonstration : `python -m app.seed` (idempotent)."""

from app.core.database import SessionLocal
from app.crud import prompt as crud_prompt
from app.crud import user as crud_user
from app.models import Comment, HelpRequest
from app.schemas.user import UserCreate

DEMO_PASSWORD = "demo-promptverse"

AUTHORS = ["camille", "mehdi", "lina", "hugo", "sarah", "yanis"]

PROMPTS = [
    ("camille", "redaction", "Réécriture d'e-mail professionnel",
     "Transforme un brouillon d'e-mail en message clair, poli et concis, avec trois objets possibles.",
     "Tu es un assistant de rédaction professionnelle.\n\nVoici un brouillon d'e-mail :\n{{brouillon}}\n\n"
     "Réécris-le pour qu'il soit clair, poli et concis, en gardant le ton : {{ton}}.\n"
     "Propose ensuite trois objets possibles.", ["email", "ton", "pro"]),
    ("mehdi", "code", "Revue de code Python pas à pas",
     "Analyse une fonction Python, signale les bugs probables et propose une version corrigée avec des tests pytest.",
     "Tu es un développeur Python senior qui fait une revue de code.\n\nVoici une fonction à analyser :\n{{code}}\n\n"
     "1. Explique en 3 phrases ce que fait la fonction.\n2. Liste les bugs probables et les cas limites non gérés.\n"
     "3. Donne la complexité en temps et en mémoire.\n4. Propose une version corrigée, typée et commentée.\n"
     "5. Écris 5 tests pytest couvrant les cas limites.\n\nRéponds en français, avec des titres courts.",
     ["python", "review", "tests"]),
    ("lina", "image", "Affiche rétro années 70",
     "Génère une description détaillée pour une affiche au style rétro : palette, typographie, composition.",
     "Décris une affiche au style années 70 sur le thème {{thème}} : palette de couleurs, typographie, "
     "composition, éclairage et grain. Termine par un prompt prêt à coller dans un générateur d'images.",
     ["midjourney", "rétro", "affiche"]),
    ("hugo", "marketing", "Fiche produit qui convertit",
     "Rédige une fiche produit e-commerce orientée bénéfices, avec titre SEO, puces et appel à l'action.",
     "Tu es copywriter e-commerce. Produit : {{produit}}. Cible : {{cible}}.\n"
     "Rédige un titre SEO (60 caractères max), 5 puces orientées bénéfices et un appel à l'action.",
     ["seo", "e-commerce"]),
    ("sarah", "productivite", "Résumé de réunion en actions",
     "Extrait les décisions, les actions avec responsables et dates, et les questions ouvertes d'une transcription.",
     "Tu es un assistant de prise de notes.\nÀ partir de la transcription ci-dessous, produis :\n"
     "- les décisions prises ;\n- les actions (responsable, échéance) ;\n- les questions restées ouvertes.\n\n"
     "Transcription : {{transcription}}", ["réunion", "notes", "todo"]),
    ("yanis", "code", "Générateur de requêtes SQL",
     "Traduit une question en langage naturel en requête SQL PostgreSQL commentée.",
     "Voici le schéma de mes tables :\n{{schéma}}\n\nÉcris une requête PostgreSQL commentée qui répond à : "
     "{{question}}. Explique chaque jointure.", ["sql", "postgres"]),
    ("mehdi", "code", "Docstrings automatiques",
     "Ajoute des docstrings Google style à un module Python sans changer le code.",
     "Ajoute des docstrings au format Google à chaque fonction et classe du code suivant, sans modifier "
     "la logique :\n{{code}}", ["python", "documentation"]),
    ("hugo", "productivite", "Compte rendu de réunion client",
     "Rédige un compte rendu prêt à envoyer au client, avec prochaines étapes et points de vigilance.",
     "À partir de ces notes de réunion client :\n{{notes}}\n\nRédige un compte rendu prêt à envoyer, "
     "avec les prochaines étapes et les points de vigilance.", ["réunion", "client"]),
    ("camille", "redaction", "Post LinkedIn à partir de notes",
     "Transforme des notes en vrac en post LinkedIn structuré, sans emojis superflus.",
     "Voici mes notes : {{notes}}\n\nÉcris un post LinkedIn de 150 mots maximum, avec une accroche, "
     "trois idées et une question pour finir.", ["linkedin", "réseaux"]),
]


def run() -> None:
    with SessionLocal() as db:
        if crud_user.get_by_username(db, AUTHORS[0]):
            print("Données de démonstration déjà présentes.")
            return
        users = {
            name: crud_user.create(
                db, UserCreate(email=f"{name}@example.com", username=name, password=DEMO_PASSWORD)
            )
            for name in AUTHORS
        }
        voters = list(users.values())
        for rank, (author, cat, title, desc, content, tags) in enumerate(PROMPTS):
            p = crud_prompt.create(
                db, users[author], title=title, description=desc, content=content, category=cat, tags=tags, draft=False
            )
            # Vrais votes des comptes de démonstration : les premiers prompts en reçoivent le plus.
            others = [v for v in voters if v.id != p.author_id]
            for v in others[: max(0, len(others) - rank // 2)]:
                crud_prompt.vote(db, p, v, 1)
        first = crud_prompt.search(db, None, q="Revue de code").items[0]
        db.add_all([
            Comment(prompt_id=first.id, author_id=users["sarah"].id,
                    content="Super utile ! J'ai ajouté « respecte PEP 8 » à l'étape 4."),
            Comment(prompt_id=first.id, author_id=users["hugo"].id,
                    content="Fonctionne très bien avec Claude. Avec GPT, précisez la version de Python."),
        ])
        db.add(HelpRequest(author_id=users["lina"].id, title="Un prompt pour résumer un long PDF ?",
                           body="Je cherche un prompt qui résume un PDF de 80 pages en gardant les chiffres clés."))
        db.commit()
        print(f"{len(PROMPTS)} prompts de démonstration créés (mot de passe des comptes : {DEMO_PASSWORD}).")


if __name__ == "__main__":
    run()
