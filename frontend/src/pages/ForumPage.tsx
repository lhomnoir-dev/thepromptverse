import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { HelpRequest, Page, Reply } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { CommentIcon } from "../components/Icons";
import { useToast } from "../components/Toasts";
import { Avatar, Pagination, Skeleton } from "../components/ui";
import { timeAgo } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const FILTERS = [
  { key: "all", label: "Toutes" },
  { key: "open", label: "Ouvertes" },
  { key: "resolved", label: "Résolues" },
] as const;

function StatusBadge({ status }: { status: HelpRequest["status"] }) {
  return <span className={`badge ${status === "open" ? "" : "badge-success"}`}>{status === "open" ? "Ouverte" : "Résolue"}</span>;
}

export function ForumPage() {
  useDocumentTitle("Forum d'entraide");
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ open: false, title: "", body: "" });
  const { data, loading } = useAsync(
    (s) => api.get<Page<HelpRequest>>("/requests", { status: filter, page }, s),
    [filter, page],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.post<HelpRequest>("/requests", { title: form.title, body: form.body });
      toast("Demande publiée.");
      navigate(`/forum/${created.id}`);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="container page">
      <div className="row between wrap" style={{ alignItems: "flex-end", gap: 16 }}>
        <div>
          <h1>Forum d'entraide</h1>
          <p className="muted" style={{ marginTop: 8 }}>Demandez de l'aide pour écrire ou améliorer un prompt, et aidez les autres.</p>
        </div>
        {user ? (
          <button className="btn btn-primary" onClick={() => setForm({ ...form, open: !form.open })}>Poser une question</button>
        ) : (
          <Link to="/connexion" state={{ from: "/forum" }} className="btn btn-secondary">Se connecter pour poser une question</Link>
        )}
      </div>

      {form.open && (
        <form className="card card-pad-lg stack" style={{ gap: 20 }} onSubmit={submit}>
          <label className="field">Sujet
            <input className="input" required minLength={5} maxLength={120} value={form.title} placeholder="ex. Un prompt pour résumer un long PDF ?" onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="field">Votre besoin
            <textarea className="textarea" required minLength={10} maxLength={5000} value={form.body} placeholder="Décrivez ce que vous voulez obtenir, ce que vous avez déjà essayé…" onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </label>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-ghost" onClick={() => setForm({ open: false, title: "", body: "" })}>Annuler</button>
            <button className="btn btn-primary">Publier la demande</button>
          </div>
        </form>
      )}

      <div role="tablist" className="tabs" aria-label="Statut">
        {FILTERS.map((f) => (
          <button key={f.key} role="tab" className="tab" aria-selected={filter === f.key} onClick={() => { setFilter(f.key); setPage(1); }}>
            {f.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="stack">{[1, 2, 3].map((i) => <Skeleton key={i} height={88} />)}</div>
      ) : data?.items.length ? (
        <div className="stack">
          {data.items.map((r) => (
            <Link key={r.id} to={`/forum/${r.id}`} className="card card-pad row" style={{ gap: 16, alignItems: "flex-start" }}>
              <Avatar name={r.author.username} />
              <div className="grow stack" style={{ gap: 6 }}>
                <div className="row wrap"><StatusBadge status={r.status} /><span className="muted" style={{ fontSize: 13 }}>{r.author.username} · {timeAgo(r.created_at)}</span></div>
                <h3 style={{ fontSize: 18, lineHeight: "26px" }}>{r.title}</h3>
                <p className="small muted clamp-2">{r.body}</p>
              </div>
              <span className="row muted" style={{ gap: 4, fontSize: 13, whiteSpace: "nowrap" }}><CommentIcon /> {r.reply_count}</span>
            </Link>
          ))}
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </div>
      ) : (
        <div className="empty"><h3>Aucune demande</h3><p className="muted">Le forum est calme pour l'instant.</p></div>
      )}
    </div>
  );
}

export function ForumRequestPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const { data: req, setData: setReq, error } = useAsync((s) => api.get<HelpRequest>(`/requests/${id}`, undefined, s), [id]);
  const { data: replies, setData: setReplies } = useAsync((s) => api.get<Reply[]>(`/requests/${id}/replies`, undefined, s), [id]);
  const [reply, setReply] = useState("");
  useDocumentTitle(req?.title ?? "Forum");

  if (error) return <div className="container page"><div className="empty"><h3>Demande introuvable</h3><Link to="/forum">Retour au forum</Link></div></div>;
  if (!req) return <div className="container page"><Skeleton height={200} /></div>;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.post<Reply>(`/requests/${id}/replies`, { content: reply });
      setReplies([...(replies ?? []), created]);
      setReply("");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };
  const toggleStatus = async () => {
    const updated = await api.patch<HelpRequest>(`/requests/${id}`, { status: req.status === "open" ? "resolved" : "open" });
    setReq({ ...req, status: updated.status });
  };

  return (
    <div className="container page" style={{ maxWidth: 880 }}>
      <nav aria-label="Fil d'ariane" className="breadcrumb"><Link to="/forum">Forum</Link><span aria-hidden="true">/</span><span>Demande</span></nav>
      <article className="card card-pad-lg stack">
        <div className="row wrap between">
          <div className="row"><StatusBadge status={req.status} /><span className="muted small">{req.author.username} · {timeAgo(req.created_at)}</span></div>
          {(user?.id === req.author.id || user?.is_admin) && (
            <button className="btn btn-outline" onClick={toggleStatus}>{req.status === "open" ? "Marquer comme résolue" : "Rouvrir"}</button>
          )}
        </div>
        <h1>{req.title}</h1>
        <p style={{ whiteSpace: "pre-wrap" }}>{req.body}</p>
      </article>
      <section className="stack" aria-labelledby="replies-title">
        <h2 id="replies-title">Réponses <span className="muted" style={{ fontWeight: 500 }}>({replies?.length ?? 0})</span></h2>
        <div>
          {(replies ?? []).map((r) => (
            <article key={r.id} className="comment">
              <Avatar name={r.author.username} />
              <div className="stack grow" style={{ gap: 6 }}>
                <div className="small"><strong>{r.author.username}</strong> <span className="muted">· {timeAgo(r.created_at)}</span></div>
                <p style={{ fontSize: 15, whiteSpace: "pre-wrap" }}>{r.content}</p>
              </div>
            </article>
          ))}
        </div>
        {user ? (
          <form className="card row" style={{ padding: 16, gap: 12, alignItems: "flex-start" }} onSubmit={send}>
            <Avatar name={user.username} />
            <div className="grow stack" style={{ gap: 12 }}>
              <label className="sr-only" htmlFor="reply">Votre réponse</label>
              <textarea id="reply" className="textarea" style={{ minHeight: 88, fontSize: 14 }} required value={reply} placeholder="Proposez un prompt, une piste, un lien vers un prompt existant…" onChange={(e) => setReply(e.target.value)} />
              <button className="btn btn-primary btn-sm" style={{ alignSelf: "flex-end", height: 40 }} disabled={!reply.trim()}>Répondre</button>
            </div>
          </form>
        ) : (
          <div className="alert alert-info"><span><Link to="/connexion" state={{ from: `/forum/${id}` }}>Connectez-vous</Link> pour répondre.</span></div>
        )}
      </section>
    </div>
  );
}
