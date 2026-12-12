import { PICK_KIND_LABELS, type PickKind } from "@shared/enums";

export const kindLabel = (k: PickKind) => PICK_KIND_LABELS[k].label;
export const kindPlural = (k: PickKind) => PICK_KIND_LABELS[k].plural;

/** Card label like "01 / FILM". */
export const cardLabel = (index: number, kind: PickKind) => `${String(index).padStart(2, "0")} / ${PICK_KIND_LABELS[kind].noun}`;

export function nameOf(m: { display_name: string | null; username: string }) {
  return m.display_name?.trim() || m.username;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** "12 Dec 2026" — the day something was shared. */
export function shortDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
