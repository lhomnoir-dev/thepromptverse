import { useState, type KeyboardEvent } from "react";
import { CloseIcon } from "./Icons";

const MAX_TAGS = 8;

export function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, "").toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, "").slice(0, 40);
}

export function TagInput({ value, onChange, id }: { value: string[]; onChange: (tags: string[]) => void; id?: string }) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !value.includes(tag) && value.length < MAX_TAGS) onChange([...value, tag]);
    setDraft("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "," || e.key === " ") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <span className="tag-input">
      {value.map((t) => (
        <span key={t} className="chip active">
          {t}
          <button type="button" aria-label={`Retirer le tag ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>
            <CloseIcon size={12} />
          </button>
        </span>
      ))}
      {value.length < MAX_TAGS && (
        <input
          id={id}
          aria-label="Ajouter un tag"
          placeholder={value.length ? "Ajouter…" : "ex. email, python…"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => draft && add(draft)}
        />
      )}
    </span>
  );
}
