"""Modération automatique du contenu publié.

Règles simples et déterministes, appliquées avant qu'un prompt (ou un commentaire,
ou une demande du forum) ne soit visible :
- données personnelles évidentes (e-mail, téléphone, IBAN) ;
- secrets qui ressemblent à des clés API ;
- spam (trop de liens, répétitions) ;
- termes interdits (liste configurable).

Le service renvoie une décision et un motif lisible par l'auteur. Il peut être
remplacé plus tard par un appel à un modèle de modération sans changer l'API.
"""

import re
from dataclasses import dataclass

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?<!\d)(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}(?!\d)")
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b")
SECRET_RE = re.compile(r"\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,})\b")
URL_RE = re.compile(r"https?://", re.IGNORECASE)
REPEAT_RE = re.compile(r"(.)\1{24,}")

# Termes refusés (à compléter par l'équipe de modération).
BLOCKED_TERMS: tuple[str, ...] = (
    "pédopornographie",
    "child sexual abuse",
    "fabriquer une bombe",
    "make a bomb",
    "ransomware builder",
)

MAX_LINKS = 3


@dataclass(frozen=True)
class ModerationResult:
    approved: bool
    reason: str | None = None


def moderate(*texts: str) -> ModerationResult:
    text = "\n".join(t for t in texts if t)
    lowered = text.lower()

    if SECRET_RE.search(text):
        return ModerationResult(False, "Le contenu semble contenir une clé API ou un secret. Retirez-la avant de publier.")
    if EMAIL_RE.search(text):
        return ModerationResult(False, "Le contenu contient une adresse e-mail. Évitez les données personnelles.")
    if PHONE_RE.search(text):
        return ModerationResult(False, "Le contenu contient un numéro de téléphone. Évitez les données personnelles.")
    if IBAN_RE.search(text):
        return ModerationResult(False, "Le contenu contient un numéro de compte bancaire. Évitez les données personnelles.")
    if len(URL_RE.findall(text)) > MAX_LINKS:
        return ModerationResult(False, f"Trop de liens (maximum {MAX_LINKS}).")
    if REPEAT_RE.search(text):
        return ModerationResult(False, "Le contenu contient des répétitions qui ressemblent à du spam.")
    for term in BLOCKED_TERMS:
        if term in lowered:
            return ModerationResult(False, "Le contenu enfreint les règles de la communauté.")
    return ModerationResult(True)
