import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/client";
import type { AdminReport, AdminStats, AdminUser, Page } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toasts";
import { Skeleton } from "../components/ui";
import { formatDate, formatNumber, timeAgo } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const STAT_LABELS: [keyof AdminStats, string][] = [
  ["users", "Utilisateurs"],
  ["new_users_7d", "Nouveaux (7 j)"],
  ["published_prompts", "Prompts publiés"],
  ["new_prompts_7d", "Nouveaux prompts (7 j)"],
  ["rejected_prompts", "Refusés par la modération"],
  ["votes", "Votes"],
  ["comments", "Commentaires"],
  ["open_requests", "Demandes ouvertes (forum)"],
  ["open_reports", "Signalements ouverts"],
];

export function AdminPage() {
  useDocumentTitle("Administration");
  const { user, loading } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<"reports" | "users">("reports");
  const [q, setQ] = useState("");
  const isAdmin = Boolean(user?.is_admin);
  const { data: stats, reload: reloadStats } = useAsync(
    async (s) => (isAdmin ? api.get<AdminStats>("/admin/stats", undefined, s) : null),
    [isAdmin],
  );
  const { data: reports, setData: setReports } = useAsync(
    async (s) => (isAdmin ? api.get<AdminReport[]>("/admin/reports", { status: "open" }, s) : []),
    [isAdmin],
  );
  const { data: users, setData: setUsers } = useAsync(
    async (s) => (isAdmin ? api.get<Page<AdminUser>>("/admin/users", { q: q || undefined }, s) : null),
    [isAdmin, q],
  );

  if (loading) return null;
  if (!user) return <Navigate to="/connexion" state={{ from: "/admin" }} replace />;
  if (!isAdmin) return <div className="container page"><div className="empty"><h3>Accès réservé aux administrateurs</h3></div></div>;

  const act = async (r: AdminReport, action: "dismiss" | "unpublish" | "delete") => {
    if (action === "delete" && !window.confirm(`Supprimer définitivement « ${r.prompt.title} » ?`)) return;
    try {
      await api.post(`/admin/reports/${r.id}`, { action });
      setReports((reports ?? []).filter((x) => (action === "dismiss" ? x.id !== r.id : x.prompt.id !== r.prompt.id)));
      reloadStats();
      toast(action === "dismiss" ? "Signalement classé." : action === "unpublish" ? "Prompt retiré." : "Prompt supprimé.");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };
  const patchUser = async (u: AdminUser, changes: Partial<AdminUser>) => {
    try {
      const updated = await api.patch<AdminUser>(`/admin/users/${u.id}`, changes);
      setUsers(users && { ...users, items: users.items.map((x) => (x.id === u.id ? updated : x)) });
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div className="container page">
      <h1>Administration</h1>
      <div className="stats-grid">
        {STAT_LABELS.map(([key, label]) => (
          <div key={key} className="card card-pad">
            {stats ? <div className="stat-value">{formatNumber(stats[key])}</div> : <Skeleton height={32} width={60} />}
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      <div role="tablist" className="tabs">
        <button role="tab" className="tab" aria-selected={tab === "reports"} onClick={() => setTab("reports")}>Signalements</button>
        <button role="tab" className="tab" aria-selected={tab === "users"} onClick={() => setTab("users")}>Utilisateurs</button>
      </div>

      {tab === "reports" && (
        <div className="card" style={{ overflowX: "auto" }}>
          {reports && reports.length === 0 ? (
            <p className="muted" style={{ padding: 24 }}>Aucun signalement en attente.</p>
          ) : (
            <table className="table">
              <thead><tr><th>Prompt</th><th>Motif</th><th>Signalé par</th><th>Date</th><th /></tr></thead>
              <tbody>
                {(reports ?? []).map((r) => (
                  <tr key={r.id}>
                    <td><Link to={`/prompts/${r.prompt.id}`}>{r.prompt.title}</Link></td>
                    <td>{r.reason}</td>
                    <td>{r.reporter.username}</td>
                    <td className="muted">{timeAgo(r.created_at)}</td>
                    <td>
                      <div className="row" style={{ justifyContent: "flex-end" }}>
                        <button className="btn btn-outline" onClick={() => act(r, "dismiss")}>Classer</button>
                        <button className="btn btn-outline" onClick={() => act(r, "unpublish")}>Retirer</button>
                        <button className="btn btn-outline btn-danger-text" onClick={() => act(r, "delete")}>Supprimer</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === "users" && (
        <div className="stack">
          <label className="search" style={{ width: 360 }}>
            <input aria-label="Rechercher un utilisateur" placeholder="Nom ou e-mail…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="card" style={{ overflowX: "auto" }}>
            <table className="table">
              <thead><tr><th>Utilisateur</th><th>E-mail</th><th>Inscrit le</th><th>Rôle</th><th>Statut</th></tr></thead>
              <tbody>
                {(users?.items ?? []).map((u) => (
                  <tr key={u.id}>
                    <td><Link to={`/u/${u.username}`}>{u.username}</Link></td>
                    <td className="muted">{u.email}</td>
                    <td className="muted">{formatDate(u.created_at)}</td>
                    <td>
                      <label className="checkbox"><input type="checkbox" checked={u.is_admin} disabled={u.id === user.id} onChange={(e) => patchUser(u, { is_admin: e.target.checked })} /> Admin</label>
                    </td>
                    <td>
                      <button className="btn btn-outline" disabled={u.id === user.id} onClick={() => patchUser(u, { is_active: !u.is_active })}>
                        {u.is_active ? "Désactiver" : "Réactiver"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
