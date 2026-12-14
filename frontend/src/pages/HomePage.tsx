import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { Page, Prompt } from "../api/types";
import { PromptCard } from "../components/PromptCard";
import { CardSkeletons, Pagination } from "../components/ui";
import { CATEGORIES } from "../lib/categories";
import { formatNumber } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const SORTS = [
  { key: "popular", label: "Populaires" },
  { key: "recent", label: "Récents" },
  { key: "trending", label: "Tendance" },
] as const;

export function HomePage() {
  useDocumentTitle("");
  const [params, setParams] = useSearchParams();
  const category = params.get("categorie") ?? "";
  const sort = params.get("tri") ?? "popular";
  const page = Number(params.get("page") ?? 1);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next);
  };

  const { data, loading, error } = useAsync(
    (signal) =>
      api.get<Page<Prompt>>("/prompts", { category: category || undefined, sort, page, page_size: 12 }, signal),
    [category, sort, page],
  );

  return (
    <>
      <section className="band">
        <div className="container hero">
          <h1>Découvrez les meilleurs prompts</h1>
          <p>
            Des prompts prêts à l'emploi, testés et votés par la communauté. Trouvez celui qu'il vous faut, ou
            partagez le vôtre.
          </p>
          <div className="row wrap chips" style={{ paddingTop: 8 }} role="group" aria-label="Catégories">
            <button className={`chip${!category ? " active" : ""}`} aria-pressed={!category} onClick={() => update({ categorie: null })}>
              Tous
            </button>
            {CATEGORIES.filter((c) => c.slug !== "autre").map((c) => (
              <button
                key={c.slug}
                className={`chip${category === c.slug ? " active" : ""}`}
                aria-pressed={category === c.slug}
                onClick={() => update({ categorie: c.slug })}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="container page">
        <div className="row between wrap" style={{ borderBottom: "1px solid var(--border)", gap: 16 }}>
          <div role="tablist" aria-label="Tri" className="tabs" style={{ borderBottom: 0 }}>
            {SORTS.map((s) => (
              <button
                key={s.key}
                role="tab"
                className="tab"
                aria-selected={sort === s.key}
                onClick={() => update({ tri: s.key === "popular" ? null : s.key })}
              >
                {s.label}
              </button>
            ))}
          </div>
          {data && (
            <span className="small muted" style={{ paddingBottom: 10 }}>
              {formatNumber(data.total)} prompt{data.total > 1 ? "s" : ""}
            </span>
          )}
        </div>

        {error && <div className="alert alert-error">{error.message}</div>}
        {loading && !data ? (
          <CardSkeletons />
        ) : data && data.items.length === 0 ? (
          <div className="empty">
            <h3>Aucun prompt pour l'instant</h3>
            <p className="muted">Soyez le premier à partager un prompt dans cette catégorie.</p>
            <Link className="btn btn-primary" to="/publier">Publier un prompt</Link>
          </div>
        ) : (
          data && (
            <>
              <div className="grid-cards" style={{ opacity: loading ? 0.6 : 1 }}>
                {data.items.map((p) => (
                  <PromptCard key={p.id} prompt={p} />
                ))}
              </div>
              <Pagination page={data.page} pages={data.pages} onChange={(p) => update({ page: String(p) })} />
            </>
          )
        )}
      </div>
    </>
  );
}
