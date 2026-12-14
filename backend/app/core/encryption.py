"""Chiffrement des clés API utilisateurs avec Fernet.

La clé maîtresse vit uniquement dans la variable d'environnement FERNET_KEY.
Les clés déchiffrées ne quittent jamais le serveur et ne sont jamais journalisées.
"""

from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings


class EncryptionNotConfigured(RuntimeError):
    pass


@lru_cache
def _fernet() -> Fernet:
    if not settings.FERNET_KEY:
        raise EncryptionNotConfigured("FERNET_KEY n'est pas définie.")
    return Fernet(settings.FERNET_KEY.encode())


def encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt(token: str) -> str | None:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return None


def mask(value: str) -> str:
    """Indice non réversible pour l'affichage : préfixe court + 4 derniers caractères."""
    if len(value) <= 8:
        return "••••"
    prefix = value[:3] if not value.startswith("sk-ant-") else "sk-ant-"
    return f"{prefix}••••••••{value[-4:]}"
