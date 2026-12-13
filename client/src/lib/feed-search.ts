/**
 * The feed's search box: its words and flags live in the URL next to the type and tag
 * (/kind/book?category=fiction&q=dune&img=1), so a search can be shared and Back returns to it.
 */

export const FEED_SEARCH_MAX = 80;

/** The flags behind the "Filters" toggle, besides the tag. */
export const FEED_FLAGS = ["img", "link", "top"] as const;
export type FeedFlag = (typeof FEED_FLAGS)[number];

export interface FeedSearchState {
  q: string;
  category?: string;
  img: boolean;
  link: boolean;
  top: boolean;
}

export function readFeedSearch(search: string): FeedSearchState {
  const p = new URLSearchParams(search);
  return {
    q: (p.get("q") ?? "").trim().slice(0, FEED_SEARCH_MAX),
    category: p.get("category") || undefined,
    img: p.get("img") === "1",
    link: p.get("link") === "1",
    top: p.get("top") === "1",
  };
}

/** The query string for a state ("" when nothing is set), in a stable order. */
export function writeFeedSearch(s: Partial<FeedSearchState>): string {
  const p = new URLSearchParams();
  if (s.category) p.set("category", s.category);
  if (s.q?.trim()) p.set("q", s.q.trim().slice(0, FEED_SEARCH_MAX));
  for (const f of FEED_FLAGS) if (s[f]) p.set(f, "1");
  return p.toString();
}

/** What carries over when the type changes: the words and the flags, never the tag (it belongs to a type). */
export function keepAcrossTypes(s: FeedSearchState): string {
  return writeFeedSearch({ ...s, category: undefined });
}

/** How many of the options behind the Filters toggle are on. */
export function advancedCount(s: FeedSearchState): number {
  return (s.category ? 1 : 0) + FEED_FLAGS.filter((f) => s[f]).length;
}

export function href(path: string, s: Partial<FeedSearchState>): string {
  const qs = writeFeedSearch(s);
  return qs ? `${path}?${qs}` : path;
}

/** "1 result", "2,738 results for “granola”". */
export function resultLine(total: number, q: string): string {
  const n = `${total.toLocaleString("en-GB")} ${total === 1 ? "result" : "results"}`;
  return q ? `${n} for “${q}”` : n;
}

/** The top bar's magnifier asks the feed to focus its search box. */
export const FOCUS_SEARCH_EVENT = "otts:focus-search";
