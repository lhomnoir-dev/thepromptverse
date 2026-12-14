const nf = new Intl.NumberFormat("fr-FR");
const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
const df = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const mf = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });

export const formatNumber = (n: number) => nf.format(n);
export const formatDate = (iso: string) => df.format(new Date(iso));
export const formatMonth = (iso: string) => mf.format(new Date(iso));

export function timeAgo(iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return "à l'instant";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(seconds / (86400 * 30)), "month");
  return rtf.format(Math.round(seconds / (86400 * 365)), "year");
}

export function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ._-]/gu, "").split(/[ ._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

const AVATAR_COLORS = ["#6C5CE7", "#0F8A6E", "#C2410C", "#2563EB", "#7C3AED", "#0E7490", "#B45309", "#BE185D"];

export function avatarColor(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

/** Variables déclarées avec la syntaxe {{nom}} dans un prompt. */
export function extractVariables(content: string): string[] {
  const found = new Set<string>();
  for (const m of content.matchAll(/\{\{\s*([\p{L}\p{N}_-]+)\s*\}\}/gu)) found.add(m[1]);
  return [...found];
}

export function fillVariables(content: string, values: Record<string, string>): string {
  return content.replace(/\{\{\s*([\p{L}\p{N}_-]+)\s*\}\}/gu, (whole, name: string) =>
    values[name]?.trim() ? values[name] : whole,
  );
}
