import { avatarColor, initials } from "../lib/format";
import { categoryLabel } from "../lib/categories";
import { DownIcon, UpIcon } from "./Icons";

export function Avatar({ name, size = 40 }: { name: string; size?: 24 | 40 | 48 | 96 }) {
  return (
    <span className={`avatar avatar-${size}`} style={{ background: avatarColor(name) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function CategoryBadge({ slug }: { slug: string }) {
  return <span className="badge">{categoryLabel(slug)}</span>;
}

export function ScorePill({ score }: { score: number }) {
  const cls = score > 0 ? "" : score < 0 ? "negative" : "neutral";
  return (
    <span className={`score-pill ${cls}`} aria-label={`Score ${score}`}>
      {score < 0 ? <DownIcon size={12} strokeWidth={3} /> : <UpIcon size={12} strokeWidth={3} />}
      {Math.abs(score)}
    </span>
  );
}

export function Skeleton({ height = 16, width = "100%" }: { height?: number; width?: number | string }) {
  return <div className="skeleton" style={{ height, width }} />;
}

export function CardSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div className="grid-cards" aria-busy="true" aria-label="Chargement">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card prompt-card">
          <Skeleton width={90} height={22} />
          <Skeleton height={24} width="80%" />
          <Skeleton height={40} />
          <Skeleton height={22} width="60%" />
        </div>
      ))}
    </div>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...nums].sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) items.push("gap");
    items.push(n);
  });
  return (
    <nav className="pagination" aria-label="Pagination">
      <button aria-label="Page précédente" disabled={page <= 1} onClick={() => onChange(page - 1)}>‹</button>
      {items.map((n, i) =>
        n === "gap" ? (
          <span key={`g${i}`} className="gap">…</span>
        ) : (
          <button key={n} aria-current={n === page ? "page" : undefined} onClick={() => onChange(n)}>
            {n}
          </button>
        ),
      )}
      <button aria-label="Page suivante" disabled={page >= pages} onClick={() => onChange(page + 1)}>›</button>
    </nav>
  );
}

/** Affiche le contenu d'un prompt en colorant les variables {{nom}}. */
export function PromptContent({ content }: { content: string }) {
  const parts = content.split(/(\{\{\s*[\p{L}\p{N}_-]+\s*\}\})/u);
  return (
    <pre className="prompt-code">
      {parts.map((part, i) => (i % 2 === 1 ? <span key={i} className="var">{part}</span> : part))}
    </pre>
  );
}
