/**
 * The search page's state, kept in the URL so a search can be shared or bookmarked:
 *   /search?q=granola&types=supermarket_product,book:fiction&img=1&link=1&top=1
 * `types` uses the same entries as a member's feed choice (shared/feed.ts): "book" is every
 * book, "book:fiction" only fiction; no entry means every type.
 */
import { FILTER_KIND_ORDER, type PickKind } from "@shared/enums";
import { parseFeedFilters, toFeedFilters, type FeedSelection } from "@shared/feed";

export interface SearchState {
  q: string;
  types: FeedSelection;
  img: boolean;
  link: boolean;
  top: boolean;
}

export const SEARCH_MAX = 80;

export function readSearch(search: string): SearchState {
  const p = new URLSearchParams(search);
  return {
    q: (p.get("q") ?? "").slice(0, SEARCH_MAX),
    types: parseFeedFilters((p.get("types") ?? "").split(",").filter(Boolean)),
    img: p.get("img") === "1",
    link: p.get("link") === "1",
    top: p.get("top") === "1",
  };
}

/** Selected entries in order; every type selected whole is the same as none. */
function entries(types: FeedSelection) {
  return toFeedFilters(types);
}

/** The page URL's query string ("" when nothing is chosen). */
export function writeSearch(s: SearchState): string {
  const p = new URLSearchParams();
  if (s.q.trim()) p.set("q", s.q.trim());
  const e = entries(s.types);
  if (e.length) p.set("types", e.join(","));
  if (s.img) p.set("img", "1");
  if (s.link) p.set("link", "1");
  if (s.top) p.set("top", "1");
  return p.toString();
}

/** The feed API's query for this search (without the page number). */
export function searchApiParams(s: SearchState): URLSearchParams {
  const p = new URLSearchParams();
  if (s.q.trim()) p.set("q", s.q.trim());
  const e = entries(s.types);
  if (e.length) p.set("show", e.join(","));
  if (s.img) p.set("img", "1");
  if (s.link) p.set("link", "1");
  if (s.top) p.set("top", "1");
  return p;
}

export function isEmptySearch(s: SearchState): boolean {
  return writeSearch(s) === "";
}

/** The types the reader picked, in the app's order. */
export function chosenKinds(types: FeedSelection): PickKind[] {
  return FILTER_KIND_ORDER.filter((k) => types[k] !== undefined);
}

/** Pick a type (all of it) or drop it, with its tags. */
export function toggleKind(types: FeedSelection, kind: PickKind): FeedSelection {
  const next = { ...types };
  if (next[kind] !== undefined) delete next[kind];
  else next[kind] = [];
  return next;
}

/** Narrow a picked type to a tag, or widen it again; dropping its last tag means the whole type. */
export function toggleTag(types: FeedSelection, kind: PickKind, tag: string): FeedSelection {
  const now = types[kind] ?? [];
  return { ...types, [kind]: now.includes(tag) ? now.filter((t) => t !== tag) : [...now, tag] };
}
