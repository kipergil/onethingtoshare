/**
 * A member's home-feed choice: which kinds it shows and, within a kind, optionally only
 * some of its tags. Stored on the member as a list of entries — "movie" (all movies) or
 * "book:fiction" (books tagged fiction) — and sent to the feed as the same list.
 * An empty list means everything, which is also what a signed-out visitor sees.
 */
import { isCategoryOf } from "./categories.js";
import { FILTER_KIND_ORDER, PICK_KINDS, isPickKind, type PickKind } from "./enums.js";

/** Kinds shown, each with the tags it is narrowed to ([] = the whole kind). Missing kinds are hidden. */
export type FeedSelection = Partial<Record<PickKind, string[]>>;

export const FEED_FILTERS_MAX = 150;

/**
 * Entries → selection. Unknown kinds (a retired one) and tags of another kind are dropped;
 * a whole-kind entry wins over that kind's tag entries.
 */
export function parseFeedFilters(entries: readonly string[] | null | undefined): FeedSelection {
  const sel: FeedSelection = {};
  const whole = new Set<PickKind>();
  for (const raw of entries ?? []) {
    const [k, tag, extra] = raw.trim().split(":");
    if (extra !== undefined || !isPickKind(k)) continue;
    if (!tag) {
      whole.add(k);
      sel[k] = [];
    } else if (!whole.has(k) && isCategoryOf(k, tag)) {
      const tags = (sel[k] ??= []);
      if (!tags.includes(tag)) tags.push(tag);
    }
  }
  return sel;
}

/** Selection → entries, in the kinds' own order. Every kind shown whole is "everything": []. */
export function toFeedFilters(sel: FeedSelection): string[] {
  const kinds = PICK_KINDS.filter((k) => sel[k] !== undefined);
  if (kinds.length === PICK_KINDS.length && kinds.every((k) => sel[k]!.length === 0)) return [];
  return kinds.flatMap((k) => (sel[k]!.length ? sel[k]!.map((t) => `${k}:${t}`) : [k]));
}

/** The kinds a selection shows, in order: all of them when it is empty. */
export function shownKinds(sel: FeedSelection): PickKind[] {
  const kinds = FILTER_KIND_ORDER.filter((k) => sel[k] !== undefined);
  return kinds.length ? kinds : [...FILTER_KIND_ORDER];
}

/** Whether a selection narrows the feed at all. */
export function isCustomFeed(sel: FeedSelection): boolean {
  return toFeedFilters(sel).length > 0;
}

/** The feed query's `show` value: entries joined by commas, or undefined for everything. */
export function feedShowParam(entries: readonly string[] | null | undefined): string | undefined {
  const normal = toFeedFilters(parseFeedFilters(entries));
  return normal.length ? normal.join(",") : undefined;
}

/** Show or hide a kind. Hiding forgets its tags; showing it again shows all of it. */
export function toggleKind(sel: FeedSelection, kind: PickKind): FeedSelection {
  const next = { ...sel };
  if (next[kind] !== undefined) delete next[kind];
  else next[kind] = [];
  return next;
}

/** Narrow a kind to a tag (showing the kind if it was hidden), or widen it again. No tags left means the whole kind. */
export function toggleTag(sel: FeedSelection, kind: PickKind, tag: string): FeedSelection {
  const tags = sel[kind] ?? [];
  return { ...sel, [kind]: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] };
}

/**
 * A narrower look inside a saved search (a collection): the kinds and tags of `within` that
 * `pick` also asks for. An empty `within` means every kind; an empty `pick` changes nothing.
 * null when nothing is left, so the caller shows no picks rather than everything.
 */
export function narrowSelection(within: FeedSelection, pick: FeedSelection): FeedSelection | null {
  const asked = Object.keys(pick) as PickKind[];
  if (!asked.length) return within;
  const all = Object.keys(within).length === 0;
  const out: FeedSelection = {};
  for (const kind of asked) {
    if (!all && within[kind] === undefined) continue;
    const outer = all ? [] : within[kind]!;
    const inner = pick[kind]!;
    const tags = !outer.length ? inner : !inner.length ? outer : inner.filter((t) => outer.includes(t));
    if (outer.length && inner.length && !tags.length) continue;
    out[kind] = tags;
  }
  return Object.keys(out).length ? out : null;
}
