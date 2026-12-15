/**
 * Collections (Seçkiler): ready-made feed searches that editors curate in Directus
 * (otts_collections). Anyone can see what a collection is and how many picks it holds;
 * only signed-in members can open its picks (the route enforces that).
 */
import { isCategoryOf } from "../../shared/categories.js";
import { isFeedSort, isPickKind, type FeedSort, type PickKind } from "../../shared/enums.js";
import type { CollectionCover, CollectionDetailResponse, CollectionSearch, CollectionSummary, FeedResponse } from "../../shared/types.js";
import { narrowSelection, parseFeedFilters, toFeedFilters } from "../../shared/feed.js";
import { TtlCache } from "../lib/ttl-cache.js";
import { COLLECTIONS, type CollectionRow, type Storage } from "../storage.js";
import { notFound } from "./errors.js";
import { feedQuery, type PickService } from "./picks.js";

/** What a member narrows a collection to: words, types or tags, flags, an order. */
export interface CollectionRefine {
  q?: string;
  types?: string[];
  img?: boolean;
  link?: boolean;
  sort?: FeedSort;
}

/** Edits in Directus show up within this long; the counts are as fresh. */
export const COLLECTIONS_TTL_MS = 5 * 60_000;
/** Pictures in a collection's mosaic. */
export const COLLECTION_COVERS = 4;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Directus reads at a time while the index is built (25 collections × 2 reads). */
const PARALLEL = 4;

/**
 * The feed search a row stands for, or null when it can't be shown: a bad slug, or nothing
 * to search by (no words and no known type), which would otherwise be the whole feed.
 * Unknown types and tags are dropped, an unknown sort falls back to the feed's default.
 */
export function searchOf(row: Pick<CollectionRow, "slug" | "q" | "types" | "with_image" | "with_link" | "sort">): CollectionSearch | null {
  if (!SLUG.test(row.slug ?? "")) return null;
  const q = (row.q ?? "").trim().slice(0, 120);
  const types = [
    ...new Set(
      (row.types ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter((t) => {
          const [kind, tag, extra] = t.split(":");
          return extra === undefined && isPickKind(kind) && (!tag || isCategoryOf(kind, tag));
        }),
    ),
  ];
  if (!q && !types.length) return null;
  const search: CollectionSearch = {};
  if (q) search.q = q;
  if (types.length) search.show = types.join(",");
  if (row.with_image) search.img = true;
  if (row.with_link) search.link = true;
  if (isFeedSort(row.sort) && row.sort !== "best") search.sort = row.sort;
  return search;
}

const queryOf = (s: CollectionSearch) => feedQuery(undefined, undefined, s.show, false, { text: s.q, hasImage: s.img, hasLink: s.link });

/** The types a search names, in its order (empty when it names none). */
function namedKinds(s: CollectionSearch): PickKind[] {
  return [...new Set((s.show ?? "").split(",").map((t) => t.split(":")[0]).filter(isPickKind))];
}

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

export function createCollectionService(storage: Storage, picks: PickService, now: () => number = Date.now) {
  const indexCache = new TtlCache<CollectionSummary[]>(COLLECTIONS_TTL_MS, 1, now);
  const detailCache = new TtlCache<CollectionDetailResponse>(COLLECTIONS_TTL_MS, 100, now);

  async function rows(): Promise<Array<{ row: CollectionRow; search: CollectionSearch }>> {
    if (!(await storage.hasCollection(COLLECTIONS.collections))) return [];
    return (await storage.listCollections()).flatMap((row) => {
      const search = searchOf(row);
      return search ? [{ row, search }] : [];
    });
  }

  async function find(slug: string) {
    const hit = (await rows()).find((r) => r.row.slug === slug);
    if (!hit) throw notFound("No collection by that name");
    return hit;
  }

  async function summarize(row: CollectionRow, search: CollectionSearch, kinds?: PickKind[]): Promise<CollectionSummary> {
    const query = queryOf(search);
    const [count, pictured] = await Promise.all([
      storage.countPicks(query),
      storage.listPicks({ ...query, hasImage: true, order: search.sort ?? "best", limit: COLLECTION_COVERS }),
    ]);
    const covers: CollectionCover[] = pictured
      .filter((p) => isPickKind(p.kind))
      .map((p) => ({ kind: p.kind as PickKind, image_url: p.image_url ?? null, images: Array.isArray(p.images) ? p.images : [] }));
    return {
      slug: row.slug,
      emoji: row.emoji || null,
      title: row.title,
      title_tr: row.title_tr || null,
      description: row.description || null,
      description_tr: row.description_tr || null,
      featured: !!row.featured,
      count,
      kinds: kinds ?? (namedKinds(search).length ? namedKinds(search) : [...new Set(covers.map((c) => c.kind))]),
      covers,
      search,
    };
  }

  return {
    /** Every published collection that holds at least one pick, in the editors' order. */
    async list(): Promise<CollectionSummary[]> {
      const cached = indexCache.get("all");
      if (cached) return cached;
      const all = await inBatches(await rows(), PARALLEL, ({ row, search }) => summarize(row, search));
      const shown = all.filter((c) => c.count > 0);
      indexCache.set("all", shown);
      return shown;
    },

    /** One collection's summary and how its picks split by type: public. */
    async detail(slug: string): Promise<CollectionDetailResponse> {
      const cached = detailCache.get(slug);
      if (cached) return cached;
      const { row, search } = await find(slug);
      const counts = await storage.countPicksByKind(queryOf(search));
      const byKind = Object.entries(counts)
        .filter(([k, n]) => isPickKind(k) && n > 0)
        .map(([kind, count]) => ({ kind: kind as PickKind, count }))
        .sort((a, b) => b.count - a.count);
      const body = { collection: await summarize(row, search, byKind.map((k) => k.kind)), byKind };
      detailCache.set(slug, body);
      return body;
    },

    /**
     * One page of a collection's picks, exactly as the feed would list them. Members only (the route
     * checks). `refine` looks further inside it: more words, some of its types or tags, another order;
     * it never reaches past the collection.
     */
    async picks(slug: string, page: number, refine: CollectionRefine = {}): Promise<FeedResponse> {
      const { search } = await find(slug);
      const within = parseFeedFilters((search.show ?? "").split(",").filter(Boolean));
      const narrowed = narrowSelection(within, parseFeedFilters(refine.types ?? []));
      if (!narrowed) return { picks: [], page, hasMore: false, ...(page === 1 ? { total: 0 } : {}) };
      const show = toFeedFilters(narrowed).join(",") || undefined;
      const text = [search.q, refine.q?.trim()].filter(Boolean).join(" ").slice(0, 200) || undefined;
      const order: FeedSort = refine.sort ?? search.sort ?? "best";
      return picks.feed(undefined, page, undefined, show, false, { text, hasImage: search.img || refine.img, hasLink: search.link || refine.link }, order);
    },
  };
}

export type CollectionService = ReturnType<typeof createCollectionService>;
