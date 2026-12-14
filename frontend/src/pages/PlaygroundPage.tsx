import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api, streamSSE } from "../api/client";
import type { ApiKeyStatus, Prompt, Provider } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { AlertIcon, PlayIcon } from "../components/Icons";
import { useToast } from "../components/Toasts";
import { extractVariables, fillVariables, formatNumber } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const MODELS: { key: Provider; label: string }[] = [
  { key: "openai", label: "OpenAI" },
  { key: "anthropic", label: "Claude" },
  { key: "gemini", label: "Gemini" },
];
const MAX_TOKENS = 4096;
const TEMPERATURE = 0.7;

export function PlaygroundPage() {
  useDocumentTitle("Playground");
  const { user, loading: authLoading } = useAuth();
  const [params] = useSearchParams();
  const promptId = params.get("prompt");
  const toast = useToast();

  const [provider, setProvider] = useState<Provider>("anthropic");
  const [content, setContent] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [output, setOutput] = useState("");
  const [model, setModel] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "streaming" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const { data: source } = useAsync(
    async (s) => (promptId ? api.get<Prompt>(`/prompts/${promptId}`, undefined, s) : null),
    [promptId],
  );
  useEffect(() => {
    if (source) setContent(source.content);
  }, [source]);

  const { data: keys } = useAsync(
    async (s) => (user ? api.get<ApiKeyStatus[]>("/users/me/api-keys", undefined, s) : []),
    [user?.id],
  );
  useEffect(() => {
    // Choisit par défaut un fournisseur déjà configuré.
    const configured = keys?.filter((k) => k.configured).map((k) => k.provider) ?? [];
    if (configured.length && !configured.includes(provider)) setProvider(configured[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);

  const variables = useMemo(() => extractVariables(content), [content]);
  const finalPrompt = fillVariables(content, values);
  const hasKey = keys?.find((k) => k.provider === provider)?.configured ?? false;
  const label = MODELS.find((m) => m.key === provider)!.label;

  if (!authLoading && !user) return <Navigate to="/connexion" state={{ from: `/playground${promptId ? `?prompt=${promptId}` : ""}` }} replace />;

  const run = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setOutput("");
    setError(null);
    setStatus("streaming");
    const started = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - started) / 1000), 100);
    try {
      await streamSSE(
        "/playground/stream",
        { provider, prompt: finalPrompt, temperature: TEMPERATURE, max_tokens: MAX_TOKENS },
        (event, data) => {
          if (event === "start") setModel(String(data.model));
          if (event === "delta") setOutput((o) => o + String(data.text));
          if (event === "error") {
            setError(String(data.detail));
            setStatus("error");
          }
          if (event === "done") setStatus("done");
        },
        ctrl.signal,
      );
      setStatus((s) => (s === "streaming" ? "done" : s));
    } catch (e) {
      if ((e as Error).name === "AbortError") setStatus("done");
      else {
        setError((e as Error).message);
        setStatus("error");
      }
    } finally {
      clearInterval(timer);
      setElapsed((performance.now() - started) / 1000);
    }
  };

  const stop = () => abortRef.current?.abort();
  const copy = async () => {
    await navigator.clipboard.writeText(output).catch(() => null);
    toast("Réponse copiée.");
  };

  const approxTokens = Math.ceil(finalPrompt.length / 4);

  return (
    <div className="container page" style={{ paddingTop: 28, gap: 20 }}>
      <div className="row between wrap" style={{ alignItems: "flex-end", gap: 16 }}>
        <div>
          <span className="muted" style={{ fontSize: 13 }}>
            Playground{source && <> · <Link to={`/prompts/${source.id}`}>{source.title}</Link></>}
          </span>
          <h1 style={{ marginTop: 4 }}>Tester un prompt</h1>
        </div>
        <div role="radiogroup" aria-label="Modèle" className="segmented">
          {MODELS.map((m) => (
            <button key={m.key} role="radio" aria-checked={provider === m.key} onClick={() => setProvider(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {keys && !hasKey && (
        <div className="alert alert-error" style={{ alignItems: "center" }}>
          <AlertIcon color="#B8472D" style={{ flex: "none" }} />
          <span className="grow">Aucune clé API {label} enregistrée. Ajoutez-la dans vos paramètres pour lancer ce modèle.</span>
          <Link to="/profil?onglet=parametres">Ajouter une clé</Link>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: 20 }}>
        <section className="card" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>Prompt</span>
            <span className="muted" style={{ fontSize: 13 }}>
              Température {String(TEMPERATURE).replace(".", ",")} · Max {formatNumber(MAX_TOKENS)} tokens
            </span>
          </div>
          {variables.map((v) => (
            <label key={v} className="field" style={{ padding: "16px 20px 0", fontSize: 13, color: "var(--text-muted)" }}>
              Variable {v}
              <textarea
                className="textarea mono"
                style={{ minHeight: 72, fontSize: 13, lineHeight: "20px" }}
                value={values[v] ?? ""}
                placeholder={`Valeur de {{${v}}}`}
                onChange={(e) => setValues({ ...values, [v]: e.target.value })}
              />
            </label>
          ))}
          <label className="sr-only" htmlFor="pg-prompt">Prompt</label>
          <textarea
            id="pg-prompt"
            className="textarea mono"
            style={{ flex: 1, margin: "16px 20px 0", width: "auto", minHeight: 260, resize: "vertical" }}
            placeholder="Écrivez ou collez un prompt. Utilisez {{nom}} pour les variables."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <div className="row between" style={{ padding: "16px 20px" }}>
            <span className="muted" style={{ fontSize: 13 }}>≈ {formatNumber(approxTokens)} tokens</span>
            <button className="btn btn-primary" disabled={!content.trim() || !hasKey || status === "streaming"} onClick={run}>
              <PlayIcon size={14} /> Exécuter
            </button>
          </div>
        </section>

        <section className="card" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>Réponse · {label}</span>
            {status === "streaming" && (
              <span className="row" style={{ fontSize: 13, fontWeight: 600, color: "var(--primary-hover)" }}>
                <span className="dot-live" aria-hidden="true" /> Génération en cours…
              </span>
            )}
          </div>
          <div className="response-body" aria-live="polite" aria-busy={status === "streaming"}>
            {error ? (
              <div className="alert alert-error" role="alert">{error}</div>
            ) : output ? (
              output
            ) : (
              <span className="muted">
                {status === "streaming" ? "En attente des premiers mots…" : "La réponse du modèle s'affichera ici, au fil de l'eau."}
              </span>
            )}
          </div>
          <div className="row between" style={{ padding: "14px 20px", borderTop: "1px solid var(--border)", fontSize: 13, color: "var(--text-muted)" }}>
            <span>
              {status === "idle" ? "Streaming" : `Streaming · ${model ?? label} · ≈ ${formatNumber(Math.ceil(output.length / 4))} tokens · ${elapsed.toFixed(1).replace(".", ",")} s`}
            </span>
            <span className="row">
              <button className="btn btn-outline" disabled={status !== "streaming"} onClick={stop}>Arrêter</button>
              <button className="btn btn-outline" disabled={!output} onClick={copy}>Copier</button>
            </span>
          </div>
        </section>
      </div>
      <p className="muted small">
        Vos appels utilisent votre propre clé, déchiffrée uniquement côté serveur au moment de l'appel. Le nombre d'exécutions par heure est limité.
      </p>
    </div>
  );
}
