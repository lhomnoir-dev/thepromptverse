from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration lue depuis les variables d'environnement (ou un fichier .env)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "ThePromptVerse"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"

    DATABASE_URL: str = "postgresql+psycopg://promptverse:promptverse@localhost:5432/promptverse"

    # Secrets : à définir dans l'environnement, jamais dans le dépôt.
    JWT_SECRET_KEY: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    # Clé maîtresse Fernet (base64 urlsafe, 32 octets). Générer avec :
    # python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    FERNET_KEY: str = ""

    CORS_ORIGINS: list[str] = ["http://localhost:5173"]

    # Playground
    PLAYGROUND_RATE_LIMIT: int = 20  # appels par fenêtre et par utilisateur
    PLAYGROUND_RATE_WINDOW_SECONDS: int = 3600
    LLM_TIMEOUT_SECONDS: float = 60.0
    OPENAI_MODEL: str = "gpt-4.1-mini"
    ANTHROPIC_MODEL: str = "claude-opus-5-5"
    GEMINI_MODEL: str = "gemini-2.5-flash"

    # Compte administrateur créé au démarrage s'il n'existe pas (optionnel)
    FIRST_ADMIN_EMAIL: str | None = None
    FIRST_ADMIN_PASSWORD: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
