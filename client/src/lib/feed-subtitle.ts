import { categoryLabel } from "@shared/categories";
import { PICK_KIND_LABELS, type PickKind } from "@shared/enums";
import type { FeedSelection } from "@shared/feed";

/**
 * The line under the feed's search: how many were found, and of what —
 * "Results (889) places found", "Results (12) places tagged “Bakery” or “Café” with a picture found for “börek”".
 * Several types are just "items"; their names are on the filter pills.
 */
export function resultTitle(s: { total: number; sel?: FeedSelection; img?: boolean; link?: boolean; q?: string }): string {
  const one = s.total === 1;
  const kinds = Object.keys(s.sel ?? {}) as PickKind[];
  const kind = kinds.length === 1 ? kinds[0] : undefined;
  const noun = kind ? (one ? PICK_KIND_LABELS[kind].label : PICK_KIND_LABELS[kind].plural).toLowerCase() : one ? "item" : "items";
  const tags = kind ? s.sel![kind]! : [];
  const tagged = tags.length ? ` tagged ${tags.map((t) => `“${categoryLabel(kind!, t)}”`).join(" or ")}` : "";
  const having = [s.img && "a picture", s.link && "a link"].filter(Boolean).join(" and ");
  const words = s.q?.trim() ? ` for “${s.q.trim()}”` : "";
  return `Results (${s.total.toLocaleString("en-GB")}) ${noun}${tagged}${having ? ` with ${having}` : ""} found${words}`;
}
