import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { Prompt, PromptInput } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ShieldIcon } from "../components/Icons";
import { PromptCard } from "../components/PromptCard";
import { TagInput } from "../components/TagInput";
import { useToast } from "../components/Toasts";
import { Skeleton } from "../components/ui";
import { CATEGORIES } from "../lib/categories";
import { extractVariables, formatNumber } from "../lib/format";
import { useDocumentTitle } from "../lib/hooks";

const EMPTY: PromptInput = { title: "", description: "", content: "", category: "redaction", tags: [], draft: false };
const LIMITS = { title: 80, description: 280, content: 4000 };

type Errors = Partial<Record<"title" | "content" | "tags" | "form", string>>;

function validate(v: PromptInput): Errors {
  const e: Errors = {};
  if (v.title.trim().length < 5) e.title = "Le titre doit faire au moins 5 caractères.";
  if (v.content.trim().length < 10) e.content = "Le contenu doit faire au moins 10 caractères.";
  return e;
}

export function PublishPage() {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id);
  useDocumentTitle(editing ? "Modifier un prompt" : "Publier un prompt");
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [values, setValues] = useState<PromptInput>(EMPTY);
  const [original, setOriginal] = useState<Prompt | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState<null | "draft" | "publish">(null);
  const [tab, setTab] = useState<"form" | "preview">("form");

  useEffect(() => {
    if (!id) return;
    api.get<Prompt>(`/prompts/${id}`).then((p) => {
      setOriginal(p);
      setValues({
        title: p.title,
        description: p.description,
        content: p.content,
        category: p.category,
        tags: p.tags,
        draft: p.status === "draft",
      });
    });
  }, [id]);

  const variables = useMemo(() => extractVariables(values.content), [values.content]);
  const set = <K extends keyof PromptInput>(key: K, val: PromptInput[K]) => {
    const next = { ...values, [key]: val };
    setValues(next);
    if (touched) setErrors(validate(next));
  };

  if (!authLoading && !user) return <Navigate to="/connexion" state={{ from: editing ? `/prompts/${id}/modifier` : "/publier" }} replace />;
  if (editing && !original) {
    return (
      <div className="container page">
        <Skeleton height={40} width={300} />
        <Skeleton height={400} />
      </div>
    );
  }

  const submit = async (draft: boolean, e?: FormEvent) => {
    e?.preventDefault();
    setTouched(true);
    const errs = validate(values);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(draft ? "draft" : "publish");
    try {
      const body = { ...values, draft };
      const saved = editing
        ? await api.patch<Prompt>(`/prompts/${id}`, body)
        : await api.post<Prompt>("/prompts", body);
      if (saved.status === "published") toast("Prompt publié ! Il est maintenant visible.");
      else if (saved.status === "draft") toast("Brouillon enregistré.", "info");
      else toast(saved.moderation_reason ?? "Votre prompt n'a pas passé la modération.", "error");
      navigate(`/prompts/${saved.id}`);
    } catch (err) {
      setErrors({ form: (err as Error).message });
    } finally {
      setSaving(null);
    }
  };

  const checks = [
    { ok: values.title.trim().length >= 5 && values.title.length <= LIMITS.title, label: `Titre clair (≤ ${LIMITS.title} caractères)` },
    { ok: Boolean(values.category) && values.tags.length > 0, label: "Catégorie et au moins un tag" },
    {
      ok: variables.length > 0,
      label: variables.length
        ? `Variable${variables.length > 1 ? "s" : ""} ${variables.map((v) => `{{${v}}}`).join(", ")} détectée${variables.length > 1 ? "s" : ""}`
        : "Ajouter une variable {{nom}} (optionnel)",
    },
    { ok: values.description.trim().length > 0, label: "Description courte (recommandée)" },
  ];

  const preview = (
    <>
      <div className="row between">
        <span className="overline">Aperçu en direct</span>
        <span className="caption" style={{ color: "var(--success-ink)", fontWeight: 600 }}>● À jour</span>
      </div>
      <PromptCard
        prompt={{
          title: values.title,
          description: values.description,
          content: values.content,
          category: values.category,
          tags: values.tags,
          author: { id: user?.id ?? "", username: user?.username ?? "vous" },
          score: 0,
          comment_count: 0,
          created_at: new Date().toISOString(),
        }}
      />
      <div className="card" style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
        <strong>Avant de publier</strong>
        {checks.map((c) => (
          <span key={c.label} className={c.ok ? "check-ok" : "muted"}>
            {c.ok ? "✓" : "○"} {c.label}
          </span>
        ))}
      </div>
    </>
  );

  return (
    <div className="container page">
      <div>
        <h1>{editing ? "Modifier le prompt" : "Publier un prompt"}</h1>
        <p className="muted" style={{ marginTop: 8 }}>
          Un seul formulaire. Votre prompt est vérifié automatiquement avant d'être visible.
        </p>
      </div>
      {original?.status === "rejected" && original.moderation_reason && (
        <div className="alert alert-error"><span><strong>Refusé par la modération.</strong> {original.moderation_reason}</span></div>
      )}

      <div role="tablist" className="tabs mobile-only" aria-label="Formulaire ou aperçu">
        <button role="tab" className="tab" aria-selected={tab === "form"} onClick={() => setTab("form")}>Formulaire</button>
        <button role="tab" className="tab" aria-selected={tab === "preview"} onClick={() => setTab("preview")}>Aperçu</button>
      </div>

      <div className="split">
        <form
          className={`card card-pad-lg split-form stack${tab === "preview" ? " desktop-only" : ""}`}
          style={{ gap: 24, padding: 32 }}
          onSubmit={(e) => submit(false, e)}
          noValidate
        >
          <label className="field">
            Titre
            <input
              className={`input${errors.title ? " has-error" : ""}`}
              value={values.title}
              maxLength={LIMITS.title}
              placeholder="ex. Résumé de réunion en actions"
              aria-invalid={Boolean(errors.title)}
              aria-describedby="title-hint"
              onChange={(e) => set("title", e.target.value)}
            />
            <span id="title-hint" className="field-hint">
              {errors.title ? <span className="field-error">{errors.title}</span> : <span />}
              <span>{values.title.length} / {LIMITS.title} caractères</span>
            </span>
          </label>
          <label className="field">
            Description courte
            <input
              className="input"
              value={values.description}
              maxLength={LIMITS.description}
              placeholder="À quoi sert ce prompt, en une phrase."
              onChange={(e) => set("description", e.target.value)}
            />
          </label>
          <label className="field">
            Contenu du prompt
            <textarea
              className={`textarea mono${errors.content ? " has-error" : ""}`}
              style={{ minHeight: 220 }}
              value={values.content}
              maxLength={LIMITS.content}
              placeholder={"Tu es un assistant…\n\nTexte : {{texte}}"}
              aria-invalid={Boolean(errors.content)}
              aria-describedby="content-hint"
              onChange={(e) => set("content", e.target.value)}
            />
            <span id="content-hint" className="field-hint">
              {errors.content ? <span className="field-error">{errors.content}</span> : <span>Utilisez {"{{nom}}"} pour déclarer une variable.</span>}
              <span>{formatNumber(values.content.length)} / {formatNumber(LIMITS.content)}</span>
            </span>
          </label>
          <div className="row wrap" style={{ gap: 16, alignItems: "flex-start" }}>
            <label className="field" style={{ flex: "1 1 200px" }}>
              Catégorie
              <select className="select" value={values.category} onChange={(e) => set("category", e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.label}</option>
                ))}
              </select>
            </label>
            <div className="field" style={{ flex: "2 1 280px" }}>
              <label htmlFor="tags-input">Tags</label>
              <TagInput id="tags-input" value={values.tags} onChange={(t) => set("tags", t)} />
              <span className="field-hint">Entrée ou virgule pour valider, 8 tags maximum.</span>
            </div>
          </div>
          <div className="alert alert-info">
            <ShieldIcon color="#5A4BD1" style={{ flex: "none", marginTop: 1 }} />
            <span>Modération automatique : le contenu est vérifié en quelques secondes. Évitez les données personnelles dans vos exemples.</span>
          </div>
          {errors.form && <div className="alert alert-error" role="alert">{errors.form}</div>}
          <div className="row wrap" style={{ justifyContent: "flex-end", gap: 12, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
            {editing && <Link to={`/prompts/${id}`} className="btn btn-ghost" style={{ marginRight: "auto" }}>Annuler</Link>}
            <button type="button" className="btn btn-secondary" disabled={saving !== null} onClick={() => submit(true)}>
              {saving === "draft" ? "Enregistrement…" : "Enregistrer en brouillon"}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving !== null}>
              {saving === "publish" ? "Vérification…" : editing && original?.status === "published" ? "Mettre à jour" : "Publier"}
            </button>
          </div>
        </form>

        <aside className={`split-preview${tab === "form" ? " desktop-only" : ""}`}>{preview}</aside>
      </div>
    </div>
  );
}
