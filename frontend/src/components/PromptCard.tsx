import { Link } from "react-router-dom";
import type { Prompt } from "../api/types";
import { timeAgo } from "../lib/format";
import { CommentIcon } from "./Icons";
import { Avatar, CategoryBadge, ScorePill } from "./ui";

type CardData = Pick<Prompt, "title" | "description" | "content" | "category" | "tags" | "author" | "score" | "comment_count" | "created_at"> & {
  id?: string;
};

/** Carte de prompt ; sans `id`, elle sert d'aperçu non cliquable (page de publication). */
export function PromptCard({ prompt }: { prompt: CardData }) {
  const body = (
    <>
      <div className="row between">
        <CategoryBadge slug={prompt.category} />
        <span className="caption muted">{timeAgo(prompt.created_at)}</span>
      </div>
      <h3>{prompt.title || "Titre du prompt"}</h3>
      <p className="small muted clamp-2">{prompt.description || prompt.content}</p>
      {prompt.tags.length > 0 && (
        <div className="row wrap" style={{ gap: 6 }}>
          {prompt.tags.slice(0, 4).map((t) => (
            <span key={t} className="chip chip-sm">#{t}</span>
          ))}
        </div>
      )}
      <div className="card-footer">
        <Avatar name={prompt.author.username} size={24} />
        <span className="small grow" style={{ fontWeight: 500 }}>{prompt.author.username}</span>
        <span className="row muted" style={{ gap: 4, fontSize: 13 }} aria-label={`${prompt.comment_count} commentaires`}>
          <CommentIcon /> {prompt.comment_count}
        </span>
        <ScorePill score={prompt.score} />
      </div>
    </>
  );
  if (!prompt.id) return <div className="card prompt-card">{body}</div>;
  return (
    <Link to={`/prompts/${prompt.id}`} className="card prompt-card">
      {body}
    </Link>
  );
}
