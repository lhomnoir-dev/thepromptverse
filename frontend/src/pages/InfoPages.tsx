import { Link } from "react-router-dom";
import { useDocumentTitle } from "../lib/hooks";

const PAGES: Record<string, { title: string; body: string[] }> = {
  "a-propos": {
    title: "À propos",
    body: [
      "ThePromptVerse est une plateforme communautaire dédiée aux prompts d'IA : on y découvre les prompts des autres et on y publie les siens.",
      "Les votes et les commentaires font remonter les meilleurs prompts ; chaque publication est vérifiée automatiquement avant d'être visible.",
    ],
  },
  regles: {
    title: "Règles de la communauté",
    body: [
      "Partagez des prompts utiles, clairs et testés. Décrivez à quoi ils servent et déclarez les variables avec la syntaxe {{nom}}.",
      "Pas de données personnelles (e-mails, téléphones, coordonnées bancaires) ni de clés API dans vos prompts ou vos exemples.",
      "Pas de contenus haineux, illégaux ou dangereux. Signalez tout prompt qui enfreint ces règles : l'équipe de modération le traitera.",
    ],
  },
  "mentions-legales": {
    title: "Mentions légales",
    body: ["Éditeur, hébergeur et contact : à compléter avant la mise en production."],
  },
  confidentialite: {
    title: "Confidentialité",
    body: [
      "Nous conservons votre adresse e-mail, votre nom d'utilisateur et un mot de passe haché (bcrypt).",
      "Vos clés API sont chiffrées (Fernet) avant d'être stockées, ne sont jamais renvoyées en clair et ne servent qu'aux appels du playground que vous lancez.",
      "Vous pouvez supprimer vos clés à tout moment depuis vos paramètres.",
    ],
  },
};

export function InfoPage({ slug }: { slug: keyof typeof PAGES }) {
  const page = PAGES[slug];
  useDocumentTitle(page.title);
  return (
    <div className="container page" style={{ maxWidth: 760 }}>
      <h1>{page.title}</h1>
      {page.body.map((p) => <p key={p} style={{ fontSize: 17, lineHeight: "28px" }}>{p}</p>)}
    </div>
  );
}

export function NotFoundPage() {
  useDocumentTitle("Page introuvable");
  return (
    <div className="container page">
      <div className="empty">
        <h3>Page introuvable</h3>
        <p className="muted">Le lien est peut-être cassé, ou la page a été déplacée.</p>
        <Link to="/" className="btn btn-primary">Retour à la galerie</Link>
      </div>
    </div>
  );
}
