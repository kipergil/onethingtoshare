import { PICK_KIND_LABELS, type PickKind } from "@shared/enums";

export const kindLabel = (k: PickKind) => PICK_KIND_LABELS[k].label;
export const kindPlural = (k: PickKind) => PICK_KIND_LABELS[k].plural;
/** The plural trimmed for tight filter chips ("Supermarket" rather than "Supermarket products"). */
export const kindChip = (k: PickKind) => (k === "supermarket_product" ? "Supermarket" : PICK_KIND_LABELS[k].plural);

/** Card label like "01 / FILM". */
export const cardLabel = (index: number, kind: PickKind) => `${String(index).padStart(2, "0")} / ${PICK_KIND_LABELS[kind].noun}`;

/** How a member is named everywhere they're shown: their @username, never their full name. */
export function nameOf(m: { username: string }) {
  return `@${m.username}`;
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

/** "just now", "5m", "3h", "2d", then the date — for comments. */
export function timeAgo(iso: string, now = Date.now()) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d`;
  return shortDate(iso);
}
