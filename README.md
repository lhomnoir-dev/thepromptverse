# ThePromptVerse

Plateforme communautaire pour **découvrir**, **publier** et **tester** des prompts d'IA.
Le cahier des charges et les maquettes validées servent de référence (Inter, `#6C5CE7`, rayons 8/12 px, interface en français).

| Partie | Pile |
| --- | --- |
| API | FastAPI · SQLAlchemy 2 · PostgreSQL · Alembic · Pydantic v2 |
| Sécurité | JWT (python-jose) · bcrypt · Fernet pour les clés API |
| LLM | OpenAI, Claude, Gemini via httpx (asynchrone, streaming SSE) |
| Web | React 19 · Vite · TypeScript · React Router |

## Fonctionnalités

- **Comptes** : inscription, connexion, jetons d'accès et de rafraîchissement, profil public, bio, changement de mot de passe.
- **Galerie** : tri Populaires / Récents / Tendance (votes des 7 derniers jours), filtres par catégorie, pagination.
- **Recherche** : mot-clé (titre, description, contenu, tag, auteur), catégories multiples avec compteurs, tags, période, tri, vue liste ou grille, état vide.
- **Détail** : contenu avec variables `{{nom}}` mises en évidence, bouton Copier, favoris, vote +1/−1 (un vote par personne, score recalculé à chaque vote), commentaires, prompts similaires, signalement.
- **Publication** : formulaire unique avec aperçu en direct, tags en chips, brouillons, modification et suppression de ses prompts.
- **Modération automatique** avant publication : données personnelles (e-mail, téléphone, IBAN), clés API, spam, termes interdits. Le motif de refus est affiché à l'auteur.
- **Clés API** (OpenAI, Claude, Gemini) : chiffrées avec Fernet, jamais renvoyées en clair (seul un indice `sk-••••3fA9` est affiché), supprimables à tout moment.
- **Playground** : exécution d'un prompt avec sa propre clé, champs pour chaque variable, réponse en streaming, arrêt, limite d'exécutions par heure.
- **Forum d'entraide** : demandes, réponses, statut ouverte / résolue.
- **Administration** : statistiques, traitement des signalements (classer, retirer, supprimer), gestion des utilisateurs (désactiver, droits admin).
- **Mobile** : barre de navigation basse, galerie en une colonne, barre de vote fixe sur le détail, onglet Aperçu sur la publication.

## Démarrage rapide (Docker)

```bash
cp backend/.env.example backend/.env
# Renseigner JWT_SECRET_KEY et FERNET_KEY (commandes de génération dans le fichier)
docker compose up --build
docker compose exec api python -m app.seed   # données de démonstration (optionnel)
```

- Site : http://localhost:5173
- API et documentation interactive : http://localhost:8000/docs

## Développement local

### API

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # puis renseigner les secrets
alembic upgrade head
python -m app.seed              # optionnel
uvicorn app.main:app --reload
```

Tests : `pytest` (SQLite en mémoire par défaut). Pour les lancer sur PostgreSQL :
`TEST_DATABASE_URL=postgresql+psycopg://… pytest`.

### Web

```bash
cd frontend
npm install
npm run dev    # http://localhost:5173, les appels /api sont redirigés vers :8000
```

## Organisation

```
backend/
  app/
    api/v1/endpoints/   auth, users, prompts, requests (forum), playground, admin
    api/deps.py         get_db, get_current_user, get_current_admin
    core/               config, base de données, sécurité (JWT, bcrypt), chiffrement (Fernet)
    crud/               accès aux données
    models/             user, prompt (+ tags), vote, comment, favorite, request (+ réponses), report
    schemas/            schémas Pydantic d'entrée et de sortie
    services/           llm_service, moderation, rate_limit
  alembic/              migrations
  tests/
frontend/
  src/api/              client HTTP (rafraîchissement du jeton, SSE), types
  src/components/       en-tête, cartes, vote, tags, toasts…
  src/pages/            un fichier par écran
  src/styles.css        jetons du design system
```

## API (extrait)

| Méthode | Route | Rôle |
| --- | --- | --- |
| POST | `/api/v1/auth/register`, `/login`, `/refresh` | Comptes et jetons |
| GET | `/api/v1/prompts?q=&category=&tag=&period=&sort=` | Liste, recherche, tri |
| GET | `/api/v1/prompts/facets` | Compteurs par catégorie et tags populaires |
| POST / PATCH / DELETE | `/api/v1/prompts[/{id}]` | Publier, modifier, supprimer |
| PUT | `/api/v1/prompts/{id}/vote` | Voter (+1, −1, 0 pour retirer) |
| GET / POST | `/api/v1/prompts/{id}/comments` | Commentaires |
| PUT / DELETE | `/api/v1/users/me/api-keys/{provider}` | Enregistrer ou supprimer une clé chiffrée |
| POST | `/api/v1/playground/run`, `/stream` | Exécuter un prompt (réponse complète ou SSE) |
| GET / POST | `/api/v1/requests[/{id}/replies]` | Forum |
| GET / POST / PATCH | `/api/v1/admin/stats`, `/reports`, `/users` | Administration |

## Sécurité

- Mots de passe hachés avec bcrypt ; jetons JWT signés, durée de vie courte pour l'accès.
- Clés API chiffrées au repos avec une clé Fernet fournie par l'environnement, déchiffrées uniquement côté serveur au moment d'un appel, jamais journalisées ni renvoyées.
- Secrets (`JWT_SECRET_KEY`, `FERNET_KEY`, mot de passe de la base) uniquement dans l'environnement ; `.env` est ignoré par git.
- Routes d'administration protégées par `get_current_admin`.
- HTTPS obligatoire en production (à configurer sur le reverse proxy).

## Limites connues

- La limite d'usage du playground est en mémoire : avec plusieurs instances, passer par Redis.
- La réinitialisation du mot de passe par e-mail n'est pas encore branchée (aucun service d'envoi configuré).
- Les modèles par défaut du playground se règlent par variables d'environnement (`OPENAI_MODEL`, `ANTHROPIC_MODEL`, `GEMINI_MODEL`).
