import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Prompt, VoteResult } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { DownIcon, UpIcon } from "./Icons";
import { useToast } from "./Toasts";

export function useVote(prompt: Prompt, onChange: (r: VoteResult) => void) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    async vote(direction: 1 | -1) {
      if (!user) {
        navigate("/connexion", { state: { from: `/prompts/${prompt.id}` } });
        return;
      }
      const value = prompt.my_vote === direction ? 0 : direction;
      setBusy(true);
      try {
        onChange(await api.put<VoteResult>(`/prompts/${prompt.id}/vote`, { value }));
      } catch (e) {
        toast((e as Error).message, "error");
      } finally {
        setBusy(false);
      }
    },
  };
}

export function VoteBox({ prompt, onChange }: { prompt: Prompt; onChange: (r: VoteResult) => void }) {
  const { vote, busy } = useVote(prompt, onChange);
  const scoreCls = prompt.my_vote > 0 ? "positive" : prompt.my_vote < 0 ? "negative" : "";
  return (
    <div className="vote">
      <button
        aria-label="Voter pour"
        aria-pressed={prompt.my_vote === 1}
        className={prompt.my_vote === 1 ? "up-active" : ""}
        disabled={busy}
        onClick={() => vote(1)}
      >
        <UpIcon />
      </button>
      <span className={`score ${scoreCls}`} aria-live="polite">{prompt.score}</span>
      <button
        aria-label="Voter contre"
        aria-pressed={prompt.my_vote === -1}
        className={prompt.my_vote === -1 ? "down-active" : ""}
        disabled={busy}
        onClick={() => vote(-1)}
      >
        <DownIcon />
      </button>
    </div>
  );
}
