import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, api } from "../api/client";
import type { Comment, Prompt, UserPublic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { CopyIcon, PlayIcon, StarIcon } from "../components/Icons";
import { useToast } from "../components/Toasts";
import { VoteBox } from "../components/VoteBox";
import { Avatar, CategoryBadge, PromptContent, Skeleton } from "../components/ui";
import { categoryLabel } from "../lib/categories";
import { extractVariables, formatDate, formatNumber, timeAgo } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const STATUS_LABEL: Record<string, string> = {
  draft: "Brouillon : visible par vous seul.",
  pending: "En cours de modération.",
  rejected: "Refusé par la modération.",
};

export function PromptPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const { data: prompt, setData: setPrompt, loading, error } = useAsync(
    (signal) => api.get<Prompt>(`/prompts/${id}`, undefined, signal),
    [id, user?.id],
  );
  const { data: comments, setData: setComments } = useAsync(
    (signal) => api.get<Comment[]>(`/prompts/${id}/comments`, undefined, signal),
    [id],
  );
  const { data: similar } = useAsync((signal) => api.get<Prompt[]>(`/prompts/${id}/similar`, undefined, signal), [id]);
  const { data: author } = useAsync(
    async (signal) => (prompt ? api.get<UserPublic>(`/users/${prompt.author.username}`, undefined, signal) : null),
    [prompt?.author.username],
  );
  useDocumentTitle(prompt?.title ?? "Prompt");

  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");

  if (error) {
    return (
      <div className="container page">
        <div className="empty">
          <h3>{error instanceof ApiError && error.status === 404 ? "Prompt introuvable" : "Erreur de chargement"}</h3>
          <p className="muted">{error.message}</p>
          <Link to="/" className="btn btn-primary">Retour à la galerie</Link>
        </div>
      </div>
    );
  }
  if (loading && !prompt) {
    return (
      <div className="container page">
        <Skeleton height={20} width={240} />
        <Skeleton height={40} width="60%" />
        <Skeleton height={300} />
      </div>
    );
  }
  if (!prompt) return null;

  const isOwner = user?.id === prompt.author.id;
  const variables = extractVariables(prompt.content);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt.content);
      toast("Prompt copié dans le presse-papiers.");
    } catch {
      toast("Impossible de copier automatiquement.", "error");
    }
  };

  const toggleFavorite = async () => {
    if (!user) return navigate("/connexion", { state: { from: `/prompts/${prompt.id}` } });
    try {
      if (prompt.is_favorite) await api.del(`/prompts/${prompt.id}/favorite`);
      else await api.put(`/prompts/${prompt.id}/favorite`);
      setPrompt({ ...prompt, is_favorite: !prompt.is_favorite });
      toast(prompt.is_favorite ? "Retiré des favoris." : "Ajouté aux favoris.");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    setSending(true);
    try {
      const created = await api.post<Comment>(`/prompts/${prompt.id}/comments`, { content: comment });
      setComments([created, ...(comments ?? [])]);
      setPrompt({ ...prompt, comment_count: prompt.comment_count + 1 });
      setComment("");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSending(false);
    }
  };

  const deleteComment = async (c: Comment) => {
    try {
      await api.del(`/prompts/${prompt.id}/comments/${c.id}`);
      setComments((comments ?? []).filter((x) => x.id !== c.id));
      setPrompt({ ...prompt, comment_count: prompt.comment_count - 1 });
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const sendReport = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const r = await api.post<{ detail: string }>(`/prompts/${prompt.id}/report`, { reason });
      toast(r.detail);
      setReporting(false);
      setReason("");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const deletePrompt = async () => {
    if (!window.confirm("Supprimer définitivement ce prompt ?")) return;
    await api.del(`/prompts/${prompt.id}`);
    toast("Prompt supprimé.");
    navigate("/profil");
  };

  const onVote = (r: { score: number; upvotes: number; downvotes: number; my_vote: -1 | 0 | 1 }) =>
    setPrompt({ ...prompt, ...r });

  const playgroundLink = `/playground?prompt=${prompt.id}`;

  return (
    <div className="container page" style={{ paddingTop: 24 }}>
      <div className="split">
        <div className="split-main">
          <nav aria-label="Fil d'ariane" className="breadcrumb">
            <Link to="/">Découvrir</Link>
            <span aria-hidden="true">/</span>
            <Link to={`/recherche?categorie=${prompt.category}`}>{categoryLabel(prompt.category)}</Link>
            <span aria-hidden="true">/</span>
            <span style={{ color: "var(--text)" }} aria-current="page">{prompt.title}</span>
          </nav>

          {prompt.status !== "published" && (
            <div className={`alert ${prompt.status === "rejected" ? "alert-error" : "alert-info"}`}>
              <span>
                <strong>{STATUS_LABEL[prompt.status]}</strong>
                {prompt.moderation_reason && <> {prompt.moderation_reason}</>}
              </span>
            </div>
          )}

          <div className="stack" style={{ gap: 12 }}>
            <CategoryBadge slug={prompt.category} />
            <h1>{prompt.title}</h1>
            {prompt.description && <p className="muted">{prompt.description}</p>}
            <div className="row wrap">
              {prompt.tags.map((t) => (
                <Link key={t} to={`/recherche?tag=${encodeURIComponent(t)}`} className="chip">#{t}</Link>
              ))}
              <span className="muted" style={{ fontSize: 13, marginLeft: 8 }}>
                Publié le {formatDate(prompt.created_at)}
                {new Date(prompt.updated_at).getTime() - new Date(prompt.created_at).getTime() > 60_000 && (
                  <> · Modifié {timeAgo(prompt.updated_at)}</>
                )} ·{" "}
                {formatNumber(prompt.views)} vue{prompt.views > 1 ? "s" : ""}
              </span>
            </div>
            {isOwner && (
              <div className="row">
                <Link to={`/prompts/${prompt.id}/modifier`} className="btn btn-outline">Modifier</Link>
                <button className="btn btn-outline btn-danger-text" onClick={deletePrompt}>Supprimer</button>
              </div>
            )}
          </div>

          <section className="card" style={{ overflow: "hidden" }} aria-label="Contenu du prompt">
            <div className="row between" style={{ padding: "12px 16px 12px 20px", borderBottom: "1px solid var(--border)" }}>
              <span className="small" style={{ fontWeight: 600 }}>Prompt</span>
              <div className="row">
                <button className="btn btn-outline" onClick={toggleFavorite} aria-pressed={prompt.is_favorite}>
                  <StarIcon filled={prompt.is_favorite} size={16} color={prompt.is_favorite ? "#B45309" : undefined} />
                  {prompt.is_favorite ? "En favori" : "Favori"}
                </button>
                <button className="btn btn-primary btn-sm" onClick={copy}>
                  <CopyIcon /> Copier
                </button>
              </div>
            </div>
            <PromptContent content={prompt.content} />
            <div className="row between wrap muted" style={{ padding: "12px 20px", fontSize: 13 }}>
              <span>
                {variables.length === 0
                  ? "Aucune variable"
                  : `${variables.length} variable${variables.length > 1 ? "s" : ""} : `}
                {variables.map((v, i) => (
                  <span key={v} className="mono" style={{ color: "var(--primary-hover)" }}>
                    {i > 0 && ", "}
                    {`{{${v}}}`}
                  </span>
                ))}
              </span>
              <span>{formatNumber(prompt.content.length)} caractères</span>
            </div>
          </section>

          <section className="stack" aria-labelledby="comments-title">
            <h2 id="comments-title">
              Commentaires <span className="muted" style={{ fontWeight: 500 }}>({prompt.comment_count})</span>
            </h2>
            {user ? (
              <form className="card row" style={{ padding: 16, alignItems: "flex-start", gap: 12 }} onSubmit={submitComment}>
                <Avatar name={user.username} />
                <div className="grow stack" style={{ gap: 12 }}>
                  <label className="field" style={{ fontWeight: 500, fontSize: 13, color: "var(--text-muted)" }}>
                    Votre commentaire
                    <textarea
                      className="textarea"
                      style={{ minHeight: 88, fontSize: 14, lineHeight: "20px" }}
                      placeholder="Partagez une amélioration, une variante ou votre résultat…"
                      value={comment}
                      maxLength={2000}
                      onChange={(e) => setComment(e.target.value)}
                    />
                  </label>
                  <button className="btn btn-primary btn-sm" style={{ alignSelf: "flex-end", height: 40 }} disabled={sending || !comment.trim()}>
                    Commenter
                  </button>
                </div>
              </form>
            ) : (
              <div className="alert alert-info">
                <span>
                  <Link to="/connexion" state={{ from: `/prompts/${prompt.id}` }}>Connectez-vous</Link> pour commenter et voter.
                </span>
              </div>
            )}
            <div>
              {(comments ?? []).map((c) => (
                <article key={c.id} className="comment">
                  <Avatar name={c.author.username} />
                  <div className="stack grow" style={{ gap: 6 }}>
                    <div className="small">
                      <Link to={`/u/${c.author.username}`} style={{ color: "var(--text)", fontWeight: 700 }}>{c.author.username}</Link>{" "}
                      <span className="muted">· {timeAgo(c.created_at)}</span>
                    </div>
                    <p style={{ fontSize: 15, whiteSpace: "pre-wrap" }}>{c.content}</p>
                    {(user?.id === c.author.id || user?.is_admin) && (
                      <button className="btn btn-ghost" style={{ alignSelf: "flex-start", height: 28, padding: "0 8px", fontSize: 13, color: "var(--text-muted)" }} onClick={() => deleteComment(c)}>
                        Supprimer
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {comments && comments.length === 0 && <p className="muted small">Aucun commentaire pour l'instant.</p>}
            </div>
          </section>
        </div>

        <aside className="split-side">
          <div className="card card-pad stack">
            <div className="row" style={{ gap: 12 }}>
              <Avatar name={prompt.author.username} size={48} />
              <div className="grow">
                <Link to={`/u/${prompt.author.username}`} style={{ color: "var(--text)", fontWeight: 600 }}>{prompt.author.username}</Link>
                {author && (
                  <div className="muted" style={{ fontSize: 13 }}>
                    {formatNumber(author.prompt_count)} prompt{author.prompt_count > 1 ? "s" : ""} · {formatNumber(author.votes_received)} votes reçus
                  </div>
                )}
              </div>
              <Link to={`/u/${prompt.author.username}`} className="btn btn-secondary btn-sm">Profil</Link>
            </div>
            <div className="vote-panel desktop-only">
              <VoteBox prompt={prompt} onChange={onVote} />
              <div className="small muted">
                {prompt.my_vote !== 0 && (
                  <strong style={{ color: "var(--text)" }}>
                    {prompt.my_vote > 0 ? "Vous avez voté pour." : "Vous avez voté contre."}
                    <br />
                  </strong>
                )}
                {formatNumber(prompt.upvotes)} vote{prompt.upvotes > 1 ? "s" : ""} positif{prompt.upvotes > 1 ? "s" : ""},{" "}
                {formatNumber(prompt.downvotes)} négatif{prompt.downvotes > 1 ? "s" : ""}. Les prompts les mieux votés remontent en tête.
              </div>
            </div>
            <Link to={playgroundLink} className="btn btn-primary btn-block">
              <PlayIcon /> Tester dans le playground
            </Link>
            {user && !isOwner && (
              reporting ? (
                <form className="stack" style={{ gap: 8 }} onSubmit={sendReport}>
                  <label className="field">
                    Motif du signalement
                    <input className="input" value={reason} minLength={3} maxLength={280} required onChange={(e) => setReason(e.target.value)} />
                  </label>
                  <div className="row">
                    <button className="btn btn-secondary btn-sm">Envoyer</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setReporting(false)}>Annuler</button>
                  </div>
                </form>
              ) : (
                <button className="btn btn-ghost muted" onClick={() => setReporting(true)}>Signaler ce prompt</button>
              )
            )}
          </div>
          {similar && similar.length > 0 && (
            <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <h2 style={{ fontSize: 16, lineHeight: "24px", marginBottom: 8 }}>Prompts similaires</h2>
              {similar.map((s) => (
                <Link key={s.id} to={`/prompts/${s.id}`} className="list-link">
                  <span>{s.title}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--success-ink)", whiteSpace: "nowrap" }}>▲ {s.score}</span>
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>

      <div className="mobile-vote-bar">
        <VoteBox prompt={prompt} onChange={onVote} />
        <button className="btn btn-outline" onClick={copy} aria-label="Copier le prompt"><CopyIcon /></button>
        <Link to={playgroundLink} className="btn btn-primary grow" style={{ height: 44, padding: "0 12px", fontSize: 15 }}>
          <PlayIcon /> Tester
        </Link>
      </div>
    </div>
  );
}
