import { categoryLabel } from "@shared/categories";
import type { PickKind } from "@shared/enums";
import { kindPlural } from "./format";

/** The feed's own line when nothing is chosen. */
export const FEED_SUBTITLE = "One pick, one line on why. Find your next favourite in what others pass on.";

/**
 * The line under the feed's filters: what's being shown, following the type, tag and
 * picture/link choices; the feed's own line when nothing is chosen.
 */
export function feedSubtitle(s: { kind?: PickKind; category?: string; img?: boolean; link?: boolean; custom?: boolean }): string {
  const what = s.kind
    ? s.category
      ? `${kindPlural(s.kind)} tagged “${categoryLabel(s.kind, s.category)}”`
      : kindPlural(s.kind)
    : s.custom
      ? "The types you chose"
      : s.img || s.link
        ? "Everything"
        : null;
  if (!what) return FEED_SUBTITLE;
  const having = [s.img && "a picture", s.link && "a link"].filter(Boolean).join(" and ");
  return `${what}${having ? ` with ${having}` : ""} — the ones people here swear by, each with a line on why.`;
}
