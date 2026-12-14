/**
 * The feed's search and filters live in the URL, so a search can be shared and Back returns to it.
 * One type, with at most one of its tags, keeps the short form (/kind/book?category=fiction&q=dune&img=1);
 * anything wider is a list of types and type:tag entries on the feed (/?types=recipe:italian,place&top=1).
 */
import { parseFeedFilters, toFeedFilters, type FeedSelection } from "@shared/feed";
import { isFeedSort, type FeedSort, type PickKind } from "@shared/enums";

export const FEED_SEARCH_MAX = 80;

/** The flags in the filter sheet's "Only show", besides the types and tags. */
export const FEED_FLAGS = ["img", "link", "top"] as const;
export type FeedFlag = (typeof FEED_FLAGS)[number];

export interface FeedSearchState {
  q: string;
  /** Types picked, each with the tags it is narrowed to ([] = all of it). Empty: every type. */
  sel: FeedSelection;
  img: boolean;
  link: boolean;
  top: boolean;
  /** The order; "best" (the default) is left out of the address. */
  sort: FeedSort;
}

export const emptySearch = (): FeedSearchState => ({ q: "", sel: {}, img: false, link: false, top: false, sort: "best" });

/**
 * The state of a feed address: the type in its path (/kind/book) and ?category= join ?types=.
 * Unknown types and tags, and tags of another type, are dropped.
 */
export function readFeedSearch(search: string, pathKind?: PickKind): FeedSearchState {
  const p = new URLSearchParams(search);
  const entries = (p.get("types") ?? "").split(",").filter(Boolean);
  if (pathKind) {
    const category = p.get("category");
    entries.push(category ? `${pathKind}:${category}` : pathKind);
  }
  return {
    q: (p.get("q") ?? "").trim().slice(0, FEED_SEARCH_MAX),
    sel: parseFeedFilters(entries),
    img: p.get("img") === "1",
    link: p.get("link") === "1",
    top: p.get("top") === "1",
    sort: readSort(search),
  };
}

/** The order in a feed address (?sort=title), "best" when there is none or it's unknown. */
export function readSort(search: string): FeedSort {
  const sort = new URLSearchParams(search).get("sort");
  return isFeedSort(sort) ? sort : "best";
}

/** The types and tags as the feed's `show` entries ([] when every type shows). */
export const selectionEntries = (sel: FeedSelection): string[] => toFeedFilters(sel);

/** The one type picked, if exactly one is. */
export function singleKind(sel: FeedSelection): PickKind | undefined {
  const kinds = Object.keys(sel) as PickKind[];
  return kinds.length === 1 ? kinds[0] : undefined;
}

/** The address of a state, in a stable order: the short /kind/ form when it fits, else /?types=. */
export function href(s: Partial<FeedSearchState>): string {
  const entries = selectionEntries(s.sel ?? {});
  const kind = singleKind(s.sel ?? {});
  const short = entries.length > 0 && kind !== undefined && (s.sel![kind]!.length <= 1);
  const parts: string[] = [];
  if (short && s.sel![kind!]!.length) parts.push(`category=${encodeURIComponent(s.sel![kind!]![0])}`);
  // Entries are plain words, colons and commas: left readable rather than escaped.
  if (!short && entries.length) parts.push(`types=${entries.map(encodeURIComponent).join(",").replace(/%3A/g, ":")}`);
  const q = s.q?.trim().slice(0, FEED_SEARCH_MAX);
  if (q) parts.push(new URLSearchParams({ q }).toString());
  for (const f of FEED_FLAGS) if (s[f]) parts.push(`${f}=1`);
  if (s.sort && s.sort !== "best") parts.push(`sort=${s.sort}`);
  const path = short ? `/kind/${kind}` : "/";
  return parts.length ? `${path}?${parts.join("&")}` : path;
}

/** How many filters are on, for the Filters button: each whole type, each tag and each flag. Not the words. */
export function activeCount(s: FeedSearchState): number {
  const picks = Object.values(s.sel).reduce((n, tags) => n + Math.max(tags!.length, 1), 0);
  return picks + FEED_FLAGS.filter((f) => s[f]).length;
}

/** The top bar's magnifier asks the feed to focus its search box. */
export const FOCUS_SEARCH_EVENT = "otts:focus-search";
