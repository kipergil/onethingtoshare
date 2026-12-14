import { categoryLabel } from "@shared/categories";
import { PICK_KIND_LABELS, type PickKind } from "@shared/enums";

/**
 * The line under the feed's filters: how many were found, and of what —
 * "Results (889) places found", "Results (12) places tagged “Bakery” with a picture found for “börek”".
 */
export function resultTitle(s: {
  total: number;
  kind?: PickKind;
  category?: string;
  img?: boolean;
  link?: boolean;
  q?: string;
}): string {
  const one = s.total === 1;
  const noun = s.kind ? (one ? PICK_KIND_LABELS[s.kind].label : PICK_KIND_LABELS[s.kind].plural).toLowerCase() : one ? "item" : "items";
  const tagged = s.kind && s.category ? ` tagged “${categoryLabel(s.kind, s.category)}”` : "";
  const having = [s.img && "a picture", s.link && "a link"].filter(Boolean).join(" and ");
  const words = s.q?.trim() ? ` for “${s.q.trim()}”` : "";
  return `Results (${s.total.toLocaleString("en-GB")}) ${noun}${tagged}${having ? ` with ${having}` : ""} found${words}`;
}
