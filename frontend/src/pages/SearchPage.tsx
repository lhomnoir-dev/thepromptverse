import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { Facets, Page, Prompt } from "../api/types";
import { useToast } from "../components/Toasts";
import { CloseIcon, SearchIcon } from "../components/Icons";
import { PromptCard } from "../components/PromptCard";
import { CardSkeletons, Pagination, Skeleton } from "../components/ui";
import { CATEGORIES, categoryLabel } from "../lib/categories";
import { formatNumber } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const PERIODS = [
  { key: "7d", label: "7 jours" },
  { key: "30d", label: "30 jours" },
  { key: "all", label: "Tout" },
];
const SORTS = [
  { key: "relevance", label: "Pertinence" },
  { key: "popular", label: "Popularité" },
  { key: "recent", label: "Plus récents" },
  { key: "trending", label: "Tendance" },
];
const SUGGESTED = ["email", "python", "seo", "réunion"];

function ResultRow({ prompt }: { prompt: Prompt }) {
  const toast = useToast();
  const copy = async () => {
    await navigator.clipboard.writeText(prompt.content).catch(() => null);
    toast("Prompt copié dans le presse-papiers.");
  };
  return (
    <article className="card card-pad card-link row" style={{ gap: 20 }}>
      <div className="stack" style={{ width: 56, flex: "none", alignItems: "center", gap: 0 }}>
        <span style={{ fontSize: 18, fontWeight: 700, color: prompt.score >= 0 ? "var(--success-ink)" : "var(--danger-ink)" }}>
          {prompt.score >= 0 ? "▲" : "▼"} {Math.abs(prompt.score)}
        </span>
        <span className="caption muted" style={{ fontWeight: 400 }}>votes</span>
      </div>
      <div className="grow stack" style={{ gap: 6 }}>
        <h3 style={{ fontSize: 18, lineHeight: "26px" }}>
          <Link to={`/prompts/${prompt.id}`} style={{ color: "var(--text)" }}>{prompt.title}</Link>
        </h3>
        <p className="small muted clamp-2">{prompt.description || prompt.content}</p>
        <div className="row wrap muted" style={{ gap: 12, fontSize: 13 }}>
          <span>{prompt.author.username}</span>
          <span aria-hidden="true">·</span>
          <span>{categoryLabel(prompt.category)}</span>
          {prompt.tags.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{prompt.tags.slice(0, 3).map((t) => `#${t}`).join(" ")}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{prompt.comment_count} commentaire{prompt.comment_count > 1 ? "s" : ""}</span>
        </div>
      </div>
      <button className="btn btn-outline desktop-only" onClick={copy}>Copier</button>
    </article>
  );
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const categories = params.getAll("categorie");
  const tags = params.getAll("tag");
  const period = params.get("periode") ?? "all";
  const sort = params.get("tri") ?? (q ? "relevance" : "popular");
  const page = Number(params.get("page") ?? 1);
  const view = params.get("vue") ?? "liste";
  const [input, setInput] = useState(q);
  useEffect(() => {
    setInput(q);
  }, [q]);
  useDocumentTitle(q ? `Recherche « ${q} »` : "Recherche");

  const update = (mutate: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params);
    mutate(next);
    if (!next.has("keepPage")) next.delete("page");
    next.delete("keepPage");
    setParams(next);
  };
  const toggle = (key: string, value: string) =>
    update((p) => {
      const all = p.getAll(key);
      p.delete(key);
      (all.includes(value) ? all.filter((v) => v !== value) : [...all, value]).forEach((v) => p.append(key, v));
    });

  const query = { q: q || undefined, category: categories, tag: tags, period };
  const { data, loading } = useAsync(
    (s) => api.get<Page<Prompt>>("/prompts", { ...query, sort, page, page_size: 10 }, s),
    [params.toString()],
  );
  const { data: facets } = useAsync(
    (s) => api.get<Facets>("/prompts/facets", query, s),
    [q, categories.join(), tags.join(), period],
  );
  const counts = Object.fromEntries((facets?.categories ?? []).map((c) => [c.name, c.count]));
  const tagChoices = [...new Set([...tags, ...(facets?.tags ?? []).map((t) => t.name)])].slice(0, 12);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update((p) => (input.trim() ? p.set("q", input.trim()) : p.delete("q")));
  };

  const summary = [q && `pour « ${q} »`, ...categories.map(categoryLabel), ...tags.map((t) => `#${t}`)].filter(Boolean).join(" · ");

  return (
    <>
      <section className="band">
        <div className="container" style={{ paddingTop: 28, paddingBottom: 28 }}>
          <form role="search" onSubmit={submit}>
            <label className="search search-lg">
              <SearchIcon size={18} color="#6C5CE7" />
              <input aria-label="Rechercher" placeholder="Rechercher un prompt, un tag, un auteur…" value={input} onChange={(e) => setInput(e.target.value)} autoFocus={!q} />
              {input && (
                <button type="button" className="search-clear" aria-label="Effacer" onClick={() => { setInput(""); update((p) => p.delete("q")); }}>
                  <CloseIcon size={12} />
                </button>
              )}
            </label>
          </form>
        </div>
      </section>
      <div className="container page">
        <div className="split" style={{ gap: 32 }}>
          <aside className="filters" aria-label="Filtres">
            <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <legend className="overline" style={{ marginBottom: 10 }}>Catégories</legend>
              {CATEGORIES.map((c) => (
                <label key={c.slug} className="checkbox">
                  <input type="checkbox" checked={categories.includes(c.slug)} onChange={() => toggle("categorie", c.slug)} />
                  {c.label}
                  <span className="muted" style={{ marginLeft: "auto" }}>{counts[c.slug] ?? 0}</span>
                </label>
              ))}
            </fieldset>
            <div className="stack" style={{ gap: 10 }}>
              <span className="overline">Tags</span>
              <div className="row wrap" style={{ gap: 6 }}>
                {!facets && <Skeleton height={28} width={180} />}
                {tagChoices.map((t) => (
                  <button key={t} className={`chip${tags.includes(t) ? " active" : ""}`} aria-pressed={tags.includes(t)} onClick={() => toggle("tag", t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <label className="field overline" style={{ gap: 8 }}>
              Trier par
              <select
                className="select"
                style={{ fontSize: 14, textTransform: "none", letterSpacing: 0 }}
                value={sort}
                onChange={(e) => update((p) => p.set("tri", e.target.value))}
              >
                {SORTS.filter((s) => s.key !== "relevance" || q).map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </label>
            <div className="stack" style={{ gap: 10 }}>
              <span className="overline">Période</span>
              <div className="row wrap" style={{ gap: 6 }}>
                {PERIODS.map((p) => (
                  <button key={p.key} className={`chip${period === p.key ? " active" : ""}`} aria-pressed={period === p.key} onClick={() => update((x) => (p.key === "all" ? x.delete("periode") : x.set("periode", p.key)))}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn btn-ghost" style={{ color: "var(--primary)", fontWeight: 600, padding: 0, justifyContent: "flex-start" }} onClick={() => setParams(q ? { q } : {})}>
              Réinitialiser les filtres
            </button>
          </aside>

          <section className="results" aria-live="polite">
            <div className="row between wrap">
              <span style={{ fontSize: 15 }}>
                <strong>{data ? `${formatNumber(data.total)} résultat${data.total > 1 ? "s" : ""}` : "Recherche…"}</strong>
                {summary && <> {summary}</>}
              </span>
              <div className="row small muted">
                {["liste", "grille"].map((v, i) => (
                  <span key={v} className="row" style={{ gap: 8 }}>
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <button
                      className="btn btn-ghost"
                      style={{ height: 28, padding: "0 6px", color: view === v ? "var(--primary)" : undefined, fontWeight: view === v ? 600 : 500 }}
                      aria-pressed={view === v}
                      onClick={() => update((p) => { p.set("vue", v); p.set("keepPage", "1"); })}
                    >
                      {v === "liste" ? "Liste" : "Grille"}
                    </button>
                  </span>
                ))}
              </div>
            </div>
            {loading && !data ? (
              <CardSkeletons count={4} />
            ) : data && data.items.length === 0 ? (
              <div className="empty">
                <SearchIcon size={40} color="#6C5CE7" strokeWidth={1.6} />
                <h3>Aucun prompt trouvé</h3>
                <p className="muted" style={{ fontSize: 15 }}>Essayez un autre mot-clé ou l'un de ces tags populaires.</p>
                <div className="row wrap" style={{ gap: 6, justifyContent: "center" }}>
                  {SUGGESTED.map((t) => (
                    <button key={t} className="chip" onClick={() => setParams({ tag: t })}>#{t}</button>
                  ))}
                </div>
              </div>
            ) : (
              data && (
                <>
                  <div className={view === "grille" ? "grid-cards" : "stack"} style={{ opacity: loading ? 0.6 : 1 }}>
                    {data.items.map((p) => (view === "grille" ? <PromptCard key={p.id} prompt={p} /> : <ResultRow key={p.id} prompt={p} />))}
                  </div>
                  <Pagination page={data.page} pages={data.pages} onChange={(n) => update((p) => { p.set("page", String(n)); p.set("keepPage", "1"); })} />
                </>
              )
            )}
          </section>
        </div>
      </div>
    </>
  );
}
