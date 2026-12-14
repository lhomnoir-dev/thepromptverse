import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { ApiKeyStatus, Page, Prompt, Provider, UserPublic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PromptCard } from "../components/PromptCard";
import { useToast } from "../components/Toasts";
import { Avatar, CardSkeletons, CategoryBadge, Pagination, Skeleton } from "../components/ui";
import { formatMonth, formatNumber } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const TABS = [
  { key: "prompts", label: "Mes prompts" },
  { key: "favoris", label: "Favoris" },
  { key: "parametres", label: "Paramètres" },
] as const;

const STATUS: Record<Prompt["status"], { label: string; color: string }> = {
  published: { label: "Publié", color: "var(--success-ink)" },
  draft: { label: "Brouillon", color: "var(--text-muted)" },
  pending: { label: "En modération", color: "var(--warning-ink)" },
  rejected: { label: "Refusé", color: "var(--danger-ink)" },
};

const PROVIDERS: Record<Provider, { name: string; ini: string; placeholder: string }> = {
  openai: { name: "OpenAI", ini: "OA", placeholder: "sk-…" },
  anthropic: { name: "Claude (Anthropic)", ini: "C", placeholder: "sk-ant-…" },
  gemini: { name: "Gemini (Google)", ini: "G", placeholder: "AIza…" },
};

function ProfileHeader({ profile, isMe, onEdit }: { profile: UserPublic; isMe: boolean; onEdit?: () => void }) {
  return (
    <div className="row wrap" style={{ gap: 24 }}>
      <Avatar name={profile.username} size={96} />
      <div className="stack" style={{ flex: "1 1 320px", gap: 6 }}>
        <h1>{profile.username}</h1>
        <p className="muted">
          {profile.bio || (isMe ? "Ajoutez une courte bio dans vos paramètres." : "")} Membre depuis {formatMonth(profile.created_at)}.
        </p>
      </div>
      <div className="row wrap" style={{ gap: 32 }}>
        <div><div className="stat-value">{formatNumber(profile.prompt_count)}</div><div className="stat-label">prompts</div></div>
        <div><div className="stat-value">{formatNumber(profile.votes_received)}</div><div className="stat-label">votes reçus</div></div>
        <div><div className="stat-value">{formatNumber(profile.favorite_count)}</div><div className="stat-label">favoris</div></div>
        {isMe && <button className="btn btn-secondary" style={{ fontSize: 15, padding: "0 20px" }} onClick={onEdit}>Modifier le profil</button>}
      </div>
    </div>
  );
}

function MyPrompts() {
  const { data, loading } = useAsync((s) => api.get<Page<Prompt>>("/users/me/prompts", { page_size: 100 }, s), []);
  if (loading) return <CardSkeletons count={3} />;
  if (!data?.items.length) {
    return (
      <div className="empty">
        <h3>Vous n'avez encore rien publié</h3>
        <p className="muted">Partagez votre premier prompt : un seul formulaire suffit.</p>
        <Link to="/publier" className="btn btn-primary">Publier un prompt</Link>
      </div>
    );
  }
  return (
    <div className="grid-cards">
      {data.items.map((p) => (
        <article key={p.id} className="card card-pad stack card-link" style={{ gap: 10 }}>
          <div className="row between">
            <CategoryBadge slug={p.category} />
            <span className="caption" style={{ color: STATUS[p.status].color, fontWeight: 600 }}>{STATUS[p.status].label}</span>
          </div>
          <h3 style={{ fontSize: 18, lineHeight: "26px" }}>
            <Link to={`/prompts/${p.id}`} style={{ color: "var(--text)" }}>{p.title}</Link>
          </h3>
          {p.status === "rejected" && p.moderation_reason && <p className="small" style={{ color: "var(--danger-ink)" }}>{p.moderation_reason}</p>}
          <div className="row muted" style={{ gap: 16, fontSize: 13 }}>
            <span>▲ {p.score}</span>
            <span>{p.comment_count} commentaire{p.comment_count > 1 ? "s" : ""}</span>
            <Link to={`/prompts/${p.id}/modifier`} style={{ marginLeft: "auto", fontWeight: 600 }}>
              Modifier
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

function Favorites() {
  const { data, loading } = useAsync((s) => api.get<Page<Prompt>>("/users/me/favorites", { page_size: 100 }, s), []);
  if (loading) return <CardSkeletons count={3} />;
  if (!data?.items.length) {
    return (
      <div className="card" style={{ padding: 48, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
        <h2 style={{ fontSize: 20 }}>Aucun favori pour l'instant</h2>
        <p className="muted">Retrouvez ici les prompts que vous avez enregistrés depuis leur page de détail.</p>
        <Link to="/" style={{ fontWeight: 600 }}>Explorer la galerie</Link>
      </div>
    );
  }
  return (
    <div className="grid-cards">
      {data.items.map((p) => <PromptCard key={p.id} prompt={p} />)}
    </div>
  );
}

function AccountForm() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ username: user!.username, email: user!.email, bio: user!.bio });
  const [pwd, setPwd] = useState<{ open: boolean; current: string; next: string }>({ open: false, current: "", next: "" });
  const [error, setError] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.patch("/users/me", form);
      await refreshUser();
      toast("Profil enregistré.");
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const changePwd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/users/me/password", { current_password: pwd.current, new_password: pwd.next });
      setPwd({ open: false, current: "", next: "" });
      toast("Mot de passe modifié.");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <section className="card card-pad-lg stack" style={{ flex: "1 1 360px", gap: 20 }}>
      <h2 style={{ fontSize: 20, lineHeight: "28px" }}>Compte</h2>
      <form className="stack" style={{ gap: 20 }} onSubmit={save}>
        <label className="field">Nom d'utilisateur
          <input className="input" value={form.username} pattern="[A-Za-z0-9_.\-]{3,40}" onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </label>
        <label className="field">Adresse e-mail
          <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="field">Bio
          <textarea className="textarea" style={{ minHeight: 88, fontSize: 14, lineHeight: "20px" }} maxLength={500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="row between">
          <button type="button" className="btn btn-ghost" style={{ color: "var(--primary)", padding: 0 }} onClick={() => setPwd({ ...pwd, open: !pwd.open })}>
            Changer le mot de passe
          </button>
          <button className="btn btn-primary">Enregistrer</button>
        </div>
      </form>
      {pwd.open && (
        <form className="stack" style={{ gap: 12, paddingTop: 16, borderTop: "1px solid var(--border)" }} onSubmit={changePwd}>
          <label className="field">Mot de passe actuel
            <input className="input" type="password" autoComplete="current-password" value={pwd.current} onChange={(e) => setPwd({ ...pwd, current: e.target.value })} required />
          </label>
          <label className="field">Nouveau mot de passe
            <input className="input" type="password" autoComplete="new-password" minLength={8} value={pwd.next} onChange={(e) => setPwd({ ...pwd, next: e.target.value })} required />
          </label>
          <button className="btn btn-secondary" style={{ alignSelf: "flex-end" }}>Modifier le mot de passe</button>
        </form>
      )}
    </section>
  );
}

function ApiKeys() {
  const toast = useToast();
  const { data: keys, setData: setKeys } = useAsync((s) => api.get<ApiKeyStatus[]>("/users/me/api-keys", undefined, s), []);
  const [editing, setEditing] = useState<Provider | null>(null);
  const [value, setValue] = useState("");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const updated = await api.put<ApiKeyStatus>(`/users/me/api-keys/${editing}`, { api_key: value });
      setKeys((keys ?? []).map((k) => (k.provider === editing ? updated : k)));
      setEditing(null);
      setValue("");
      toast(`Clé ${PROVIDERS[updated.provider].name} enregistrée et chiffrée.`);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };
  const remove = async (p: Provider) => {
    if (!window.confirm(`Supprimer la clé ${PROVIDERS[p].name} ?`)) return;
    await api.del(`/users/me/api-keys/${p}`);
    setKeys((keys ?? []).map((k) => (k.provider === p ? { ...k, configured: false, hint: null } : k)));
    toast("Clé supprimée.");
  };

  return (
    <section className="card card-pad-lg stack" style={{ flex: "1.4 1 480px", gap: 20 }}>
      <div>
        <h2 style={{ fontSize: 20, lineHeight: "28px" }}>Clés API</h2>
        <p className="small muted" style={{ marginTop: 6 }}>
          Utilisées uniquement pour le playground. Chiffrées sur nos serveurs, jamais réaffichées en clair.
        </p>
      </div>
      {!keys && <Skeleton height={72} />}
      {keys?.map((k) => {
        const meta = PROVIDERS[k.provider];
        return (
          <div key={k.provider} className="key-row">
            <span className="key-logo" aria-hidden="true">{meta.ini}</span>
            <div className="grow stack" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600 }}>{meta.name}</span>
              <span className={`muted${k.hint ? " mono" : ""}`} style={{ fontSize: 13 }}>{k.hint ?? "Aucune clé enregistrée"}</span>
            </div>
            <span className={`badge ${k.configured ? "badge-success" : "badge-muted"}`} style={{ alignSelf: "center" }}>
              {k.configured ? "Configurée" : "Non configurée"}
            </span>
            <button className="btn btn-outline" style={{ height: 40, padding: "0 16px" }} onClick={() => { setEditing(k.provider); setValue(""); }}>
              {k.configured ? "Remplacer" : "Ajouter"}
            </button>
            {k.configured && (
              <button className="btn btn-ghost btn-danger-text" onClick={() => remove(k.provider)} aria-label={`Supprimer la clé ${meta.name}`}>
                Supprimer
              </button>
            )}
            {editing === k.provider && (
              <form className="row wrap" style={{ flexBasis: "100%", gap: 8 }} onSubmit={save}>
                <label className="sr-only" htmlFor={`key-${k.provider}`}>Clé {meta.name}</label>
                <input
                  id={`key-${k.provider}`}
                  className="input mono grow"
                  type="password"
                  autoComplete="off"
                  placeholder={meta.placeholder}
                  minLength={8}
                  required
                  autoFocus
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
                <button className="btn btn-primary">Enregistrer</button>
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Annuler</button>
              </form>
            )}
          </div>
        );
      })}
      <p className="muted" style={{ fontSize: 13 }}>
        En cas de fuite, remplacez ou supprimez votre clé ici, puis régénérez-la chez le fournisseur.
      </p>
    </section>
  );
}

export function MyProfilePage() {
  const { user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("onglet") as (typeof TABS)[number]["key"]) ?? "prompts";
  useDocumentTitle("Mon profil");
  if (loading) return null;
  if (!user) return <Navigate to="/connexion" state={{ from: "/profil" }} replace />;
  const select = (key: string) => setParams(key === "prompts" ? {} : { onglet: key });

  return (
    <>
      <section className="band">
        <div className="container stack" style={{ paddingTop: 40, gap: 28 }}>
          <ProfileHeader profile={user} isMe onEdit={() => select("parametres")} />
          <div role="tablist" className="tabs flush">
            {TABS.map((t) => (
              <button key={t.key} role="tab" className="tab" aria-selected={tab === t.key} onClick={() => select(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="container page">
        {tab === "prompts" && <MyPrompts />}
        {tab === "favoris" && <Favorites />}
        {tab === "parametres" && (
          <div className="row wrap" style={{ gap: 24, alignItems: "flex-start" }}>
            <AccountForm />
            <ApiKeys />
          </div>
        )}
      </div>
    </>
  );
}

export function PublicProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [username]);
  const { data: profile, error } = useAsync((s) => api.get<UserPublic>(`/users/${username}`, undefined, s), [username]);
  const { data: prompts, loading } = useAsync(
    (s) => api.get<Page<Prompt>>(`/users/${username}/prompts`, { page, page_size: 12 }, s),
    [username, page],
  );
  useDocumentTitle(username ?? "Profil");
  if (user && user.username === username) return <Navigate to="/profil" replace />;
  if (error) {
    return (
      <div className="container page"><div className="empty"><h3>Utilisateur introuvable</h3><Link to="/">Retour à la galerie</Link></div></div>
    );
  }
  return (
    <>
      <section className="band">
        <div className="container" style={{ paddingTop: 40, paddingBottom: 32 }}>
          {profile ? <ProfileHeader profile={profile} isMe={false} /> : <Skeleton height={96} />}
        </div>
      </section>
      <div className="container page">
        <h2>Prompts publiés</h2>
        {loading && !prompts ? (
          <CardSkeletons count={3} />
        ) : prompts?.items.length ? (
          <>
            <div className="grid-cards">{prompts.items.map((p) => <PromptCard key={p.id} prompt={p} />)}</div>
            <Pagination page={prompts.page} pages={prompts.pages} onChange={setPage} />
          </>
        ) : (
          <p className="muted">Aucun prompt publié pour l'instant.</p>
        )}
      </div>
    </>
  );
}
