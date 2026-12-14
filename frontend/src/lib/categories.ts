export const CATEGORIES = [
  { slug: "redaction", label: "Rédaction" },
  { slug: "code", label: "Code" },
  { slug: "image", label: "Image" },
  { slug: "marketing", label: "Marketing" },
  { slug: "productivite", label: "Productivité" },
  { slug: "autre", label: "Autre" },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]["slug"];

export function categoryLabel(slug: string): string {
  return CATEGORIES.find((c) => c.slug === slug)?.label ?? slug;
}
