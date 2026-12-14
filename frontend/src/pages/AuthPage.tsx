import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Logo } from "../components/Icons";
import { useToast } from "../components/Toasts";
import { useDocumentTitle } from "../lib/hooks";

export function AuthPage({ mode: initial = "login" }: { mode?: "login" | "signup" }) {
  const [mode, setMode] = useState(initial);
  const signup = mode === "signup";
  useDocumentTitle(signup ? "Créer un compte" : "Connexion");
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const mismatch = signup && confirm.length > 0 && confirm !== password;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (signup && password !== confirm) return setError("Les mots de passe ne correspondent pas.");
    setBusy(true);
    try {
      if (signup) {
        await register(email, username, password);
        toast("Bienvenue sur ThePromptVerse !");
      } else {
        await login(email, password, remember);
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "calc(100vh - 72px)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28, padding: "48px 16px" }}>
      <Link to="/" className="brand" style={{ fontSize: 20 }}>
        <Logo size={36} /> ThePromptVerse
      </Link>
      <div className="card stack" style={{ width: "100%", maxWidth: 480, padding: 32, gap: 24 }}>
        <div role="tablist" className="segmented soft">
          <button role="tab" aria-selected={!signup} onClick={() => { setMode("login"); setError(null); }}>Connexion</button>
          <button role="tab" aria-selected={signup} onClick={() => { setMode("signup"); setError(null); }}>Inscription</button>
        </div>
        <div>
          <h1 style={{ fontSize: 24, lineHeight: "32px" }}>{signup ? "Créer un compte" : "Bon retour parmi nous"}</h1>
          <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>
            {signup ? "Publiez vos prompts et votez pour les meilleurs." : "Connectez-vous pour publier, voter et commenter."}
          </p>
        </div>
        <form className="stack" style={{ gap: 20 }} onSubmit={submit}>
          {signup && (
            <label className="field">
              Nom d'utilisateur
              <input className="input" placeholder="ex. promptmaster" autoComplete="username" required pattern="[A-Za-z0-9_.\-]{3,40}" title="3 à 40 caractères : lettres, chiffres, . _ -" value={username} onChange={(e) => setUsername(e.target.value)} />
            </label>
          )}
          <label className="field">
            Adresse e-mail
            <input className="input" type="email" placeholder="vous@exemple.fr" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            Mot de passe
            <input className="input" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
            {signup && <span className="field-hint">8 caractères minimum.</span>}
          </label>
          {signup && (
            <label className="field">
              Confirmer le mot de passe
              <input className={`input${mismatch ? " has-error" : ""}`} type="password" autoComplete="new-password" required aria-invalid={mismatch} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              {mismatch && <span className="field-error">Les mots de passe ne correspondent pas.</span>}
            </label>
          )}
          {!signup && (
            <div className="row between small">
              <label className="checkbox">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Rester connecté
              </label>
              <button type="button" className="btn btn-ghost" style={{ height: 28, padding: 0, color: "var(--primary)" }} onClick={() => setForgot(!forgot)}>
                Mot de passe oublié ?
              </button>
            </div>
          )}
          {forgot && !signup && (
            <div className="alert alert-info">
              La réinitialisation par e-mail arrive bientôt. En attendant, contactez un administrateur de la plateforme.
            </div>
          )}
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Un instant…" : signup ? "Créer mon compte" : "Se connecter"}
          </button>
        </form>
        <p className="muted" style={{ textAlign: "center", fontSize: 13, lineHeight: "20px" }}>
          En continuant, vous acceptez les <Link to="/regles">conditions d'utilisation</Link> et la{" "}
          <Link to="/confidentialite">politique de confidentialité</Link>.
        </p>
      </div>
    </div>
  );
}
