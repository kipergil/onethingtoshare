import { PICK_KIND_LABELS, isPickKind, type FeedSort, type PickKind } from "../../shared/enums.js";
import { SEARCHED_FIELDS, searchTextOf } from "../../shared/search-text.js";
import { NO_TRANSLATION, translationFields, type Translator } from "../lib/translate.js";
import { categoryLabel, isCategoryOf, keepCategories } from "../../shared/categories.js";
import { parseFeedFilters, toFeedFilters } from "../../shared/feed.js";
import { isMyOneSlot, keepMyOne, planMyOne, type MyOneHolder } from "../../shared/my-one.js";
import { MAX_IMAGES_PER_PICK } from "../../shared/images.js";
import { completenessOf } from "../../shared/completeness.js";
import type { MyPicksQuery, PickCreateInput, PickUpdateInput } from "../../shared/schemas.js";
import type { AdjacentResponse, FeedResponse, FeedSectionsResponse, MyPicksResponse, Pick as PickDto, SectionItem, SimilarResponse } from "../../shared/types.js";
import { TtlCache } from "../lib/ttl-cache.js";
import { COLLECTIONS, type MemberRow, type PickRow, type Storage } from "../storage.js";
import { AppError, badRequest, forbidden, notFound, unauthorized } from "./errors.js";
import { ANON_PREVIEW_LIMIT } from "../../shared/preview.js";
import { shapePickCreate, shapePickUpdate } from "./payload.js";
import { canDeletePick, canEditPick, canViewPick, isOwner, type Viewer } from "./permissions.js";

export const FEED_PAGE_SIZE = 24;

/** A stored csv value as a list: Directus gives an array, older rows null or "". */
export function storedCategories(value: PickRow["categories"]): string[] {
  if (Array.isArray(value)) return value;
  return typeof value === "string" && value ? value.split(",") : [];
}

/** 400 unless every category belongs to `kind`. Returns them deduplicated, in the order given. */
export function assertCategoriesOf(kind: PickKind, categories: string[]): string[] {
  const foreign = categories.filter((c) => !isCategoryOf(kind, c));
  if (foreign.length) {
    throw badRequest(`${foreign.map((c) => `"${categoryLabel(kind, c)}"`).join(", ")} ${foreign.length > 1 ? "aren't categories" : "isn't a category"} for ${PICK_KIND_LABELS[kind].plural.toLowerCase()}`);
  }
  return [...new Set(categories)];
}

/** Rows whose kind has been retired are left out rather than sent to a client that can't show them. */
const hasKnownKind = (row: PickRow) => isPickKind(row.kind);

export interface FeedFind {
  text?: string;
  hasImage?: boolean;
  hasLink?: boolean;
}

/** The published picks a feed search asks for: the one query behind the feed, its count and the collections. */
export function feedQuery(kind: PickKind | undefined, category: string | undefined, show: string | undefined, myOneOnly = false, find: FeedFind = {}) {
  // A member's feed choice applies to the whole feed only; a kind's own tab shows that kind.
  const selection = !kind && show ? parseFeedFilters(show.split(",")) : {};
  const include = Object.entries(selection).map(([k, categories]) => ({ kind: k as PickKind, categories: categories! }));
  return {
    kind,
    category,
    include: toFeedFilters(selection).length ? include : undefined, // "everything" needs no filter
    myOneOnly: myOneOnly || undefined,
    text: find.text || undefined,
    hasImage: find.hasImage || undefined,
    hasLink: find.hasLink || undefined,
    status: "published" as const,
  };
}

export function toPickDto(row: PickRow): PickDto {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    creator: row.creator ?? null,
    note: row.note ?? null,
    link_url: row.link_url ?? null,
    ...(row.image_url !== undefined ? { image_url: row.image_url } : {}),
    ...(row.images !== undefined ? { images: Array.isArray(row.images) ? row.images : [] } : {}),
    // Values no longer in the kind's list are hidden, not shown as raw slugs.
    ...(row.categories !== undefined ? { categories: keepCategories(row.kind, storedCategories(row.categories)) } : {}),
    // A slot whose tag the pick no longer has is not shown.
    ...(row.my_one !== undefined ? { my_one: keepMyOne(row.kind, storedCategories(row.categories), storedCategories(row.my_one)) } : {}),
    ...(row.former_my_one !== undefined
      ? { former_my_one: keepMyOne(row.kind, storedCategories(row.categories), storedCategories(row.former_my_one)) }
      : {}),
    status: row.status,
    date_created: row.date_created,
    date_updated: row.date_updated ?? null,
    member: {
      id: row.member.id,
      username: row.member.username,
      display_name: row.member.display_name ?? null,
      avatar_url: row.member.avatar_url ?? null,
    },
  };
}

type ImageStorage = Pick<Storage, "getImage" | "deleteImage">;

/**
 * Images a pick may reference: at most MAX_IMAGES_PER_PICK, each one an upload in the
 * app's folder made by `ownerId`. Ids already on the pick are accepted as they are,
 * so an admin editing someone's pick can keep that member's images.
 */
export async function assertImagesAttachable(storage: ImageStorage, ids: string[], ownerId: string, alreadyOnPick: string[] = []) {
  if (ids.length > MAX_IMAGES_PER_PICK) throw badRequest(`Up to ${MAX_IMAGES_PER_PICK} images per item`);
  for (const id of ids) {
    if (alreadyOnPick.includes(id)) continue;
    const image = await storage.getImage(id);
    if (!image || image.ownerId !== ownerId) throw badRequest("One of the images isn't available — upload it again");
  }
}

/** Best effort: a file left behind is harmless, a failed save is not. */
async function deleteImages(storage: ImageStorage, ids: string[]) {
  await Promise.all(ids.map((id) => storage.deleteImage(id).catch((err) => console.warn("[images] delete failed", id, err))));
}

/** How many similar picks an item page shows, and how many candidates each lookup reads. */
export const SIMILAR_COUNT = 6;
export const SIMILAR_SCAN = 40;

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/**
 * The picks most like `pick`, best first: more shared tags, then the same maker (author, brand,
 * director…); ties keep the candidates' own order (the most complete, then newest, as read).
 * The pick itself is never included; callers read published picks only.
 */
export function rankSimilar(pick: PickRow, candidates: PickRow[], limit = SIMILAR_COUNT): PickRow[] {
  const tags = new Set(storedCategories(pick.categories));
  const maker = norm(pick.creator);
  const seen = new Set<string>([pick.id]);
  const scored = candidates.flatMap((c) => {
    if (seen.has(c.id) || !isPickKind(c.kind)) return [];
    seen.add(c.id);
    const shared = storedCategories(c.categories).filter((t) => tags.has(t)).length;
    const sameMaker = maker !== "" && norm(c.creator) === maker ? 1 : 0;
    const sameKind = c.kind === pick.kind ? 1 : 0;
    return [{ c, key: [sameKind, shared, sameMaker] }];
  });
  // Array.prototype.sort is stable, so equal keys stay in the order they were read.
  scored.sort((a, b) => {
    for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return b.key[i] - a.key[i];
    return 0;
  });
  return scored.slice(0, limit).map((s) => s.c);
}

/**
 * Settle the open requests on a pick that's going away, so none is left waiting on nothing.
 * A removal being approved is closed here too and then marked approved by its caller.
 */
export async function closePendingRequests(storage: Storage, pickId: string, reviewerId: string, note: string) {
  if (!(await storage.hasCollection(COLLECTIONS.changeRequests))) return;
  const open = await storage.listChangeRequests({ pickId, status: "pending", limit: 200 });
  const now = new Date().toISOString();
  for (const r of open) {
    await storage.updateChangeRequest(r.id, { status: "rejected", reviewer: reviewerId, review_note: note, date_reviewed: now });
  }
}

/** How long a published pick's "More like this" list is reused before it's worked out again. */
export const SIMILAR_TTL_MS = 5 * 60_000;
const SIMILAR_CACHE_SIZE = 1000;

/** How many picks each feed section shows. */
export const SECTION_SIZE = 6;
/** Trending counts likes and comments from this many days back. */
export const TRENDING_DAYS = 7;
/** A comment says more than a tap on the heart. */
const COMMENT_WEIGHT = 2;
/** How many top-counted picks to look up per section: some may be drafts or gone. */
const SECTION_SCAN = 24;

/** Pick ids by count, most first; ties go to the more liked, then the more recent id order given. */
function topIds(score: Map<string, number>, likes: Map<string, number>): string[] {
  return [...score.keys()]
    .sort((a, b) => score.get(b)! - score.get(a)! || (likes.get(b) ?? 0) - (likes.get(a) ?? 0))
    .slice(0, SECTION_SCAN);
}

export function createPickService(storage: Storage, now: () => number = Date.now, translate?: Translator) {
  /**
   * The pick's title and note in Turkish and English, or null when there's no translator or it
   * failed: saving never waits on, or fails because of, a translation.
   */
  async function translationOf(p: { kind: string; title: string; creator?: string | null; note?: string | null }) {
    if (!translate) return null;
    try {
      const [t] = await translate([{ id: "pick", kind: p.kind, title: p.title, creator: p.creator, note: p.note }]);
      return t ? translationFields(t) : null;
    } catch {
      return null;
    }
  }

  // Published picks only: the same list for everyone, so it can be shared. Any write through this
  // service empties it; writes elsewhere (Directus, other instances) show within SIMILAR_TTL_MS.
  const similarCache = new TtlCache<SimilarResponse>(SIMILAR_TTL_MS, SIMILAR_CACHE_SIZE, now);
  // The feed's sections are the same for everyone too. Likes and comments don't clear it: a
  // trending list a few minutes old is fine, and recounting on every tap would cost more.
  const sectionsCache = new TtlCache<FeedSectionsResponse>(SIMILAR_TTL_MS, 1, now);
  const forgetLists = () => {
    similarCache.clear();
    sectionsCache.clear();
  };

  /** Counts per pick, or none while the collection doesn't exist yet. */
  async function countsOf(what: "likes" | "comments", since: string | null): Promise<Map<string, number>> {
    if (!(await storage.hasCollection(COLLECTIONS[what]))) return new Map();
    return storage.countByPick(what, since);
  }

  async function deletePickAndImages(pick: PickRow) {
    forgetLists();
    await storage.deletePick(pick.id);
    await deleteImages(storage, Array.isArray(pick.images) ? pick.images : []);
  }

  async function loadEditable(viewer: Viewer, id: string): Promise<PickRow> {
    const pick = await storage.getPick(id);
    if (!pick || !canViewPick(viewer, pick)) throw notFound("Thing not found");
    if (!canEditPick(viewer, pick)) throw forbidden("Only the person who shared this can change it — suggest a change instead");
    return pick;
  }

  async function loadVisible(viewer: Viewer, id: string): Promise<PickRow> {
    const pick = await storage.getPick(id);
    if (!pick || !canViewPick(viewer, pick)) throw notFound("Thing not found");
    return pick;
  }

  /** Apply an update to a pick the caller has already been allowed to change. */
  async function applyUpdate(current: PickRow, input: PickUpdateInput) {
    const id = current.id;
    const patch = shapePickUpdate(input);
    const kind = patch.kind ?? current.kind;
    if (patch.categories !== undefined) {
      patch.categories = assertCategoriesOf(kind, storedCategories(patch.categories));
    } else if (patch.kind && patch.kind !== current.kind && current.categories !== undefined) {
      // A new kind keeps only the tags that also belong to it (a "Comedy" movie that becomes a series stays "Comedy").
      const before = storedCategories(current.categories);
      const kept = keepCategories(kind, before);
      if (kept.length !== before.length) patch.categories = kept;
    }
    // "My one" follows the pick: a new kind or a draft gives every slot up, and a dropped tag
    // gives up that tag's slot. Only sent when something actually changes.
    if (current.my_one !== undefined || current.former_my_one !== undefined) {
      const nextCategories = patch.categories !== undefined ? storedCategories(patch.categories) : storedCategories(current.categories);
      const kindChanged = patch.kind !== undefined && patch.kind !== current.kind;
      for (const field of ["my_one", "former_my_one"] as const) {
        if (current[field] === undefined) continue;
        const before = storedCategories(current[field]);
        // A new kind starts afresh; a draft gives up its slots but keeps its history.
        const clear = kindChanged || (field === "my_one" && patch.status === "draft");
        const after = clear ? [] : before.filter((v) => isMyOneSlot(kind, nextCategories, v));
        if (after.length !== before.length) patch[field] = after;
      }
    }
    if (Object.keys(patch).length === 0) return toPickDto(current);
    // A new title or note makes the translations stale: translate again, or clear them for the
    // translations fixer to fill in. Only once Directus has the fields (reads leave out missing ones).
    const textChanged = (patch.title !== undefined && patch.title !== current.title) || (patch.note !== undefined && patch.note !== current.note);
    if (textChanged && current.title_tr !== undefined) Object.assign(patch, (await translationOf({ ...current, ...patch })) ?? NO_TRANSLATION);
    // What search matches, rewritten in the same write when any of it changes.
    if (SEARCHED_FIELDS.some((f) => f in patch)) patch.search_text = searchTextOf({ ...current, ...patch });
    if (patch.image_url !== undefined || patch.images !== undefined || patch.link_url !== undefined) {
      patch.completeness = completenessOf({ ...current, ...patch });
    }
    const before = Array.isArray(current.images) ? current.images : [];
    // null means "no photos any more" (payload.ts stores an emptied list as null).
    const nextImages = patch.images === undefined ? undefined : (patch.images ?? []);
    if (nextImages?.length) await assertImagesAttachable(storage, nextImages, current.member.id, before);
    const saved = toPickDto(await storage.updatePick(id, patch));
    forgetLists();
    if (nextImages) await deleteImages(storage, before.filter((img) => !nextImages.includes(img)));
    return saved;
  }

  return {
    /**
     * Up to six published picks like this one, for the bottom of its page. `shared` says the
     * answer is the same for everyone (the pick is published), so caches may keep it.
     */
    async similar(viewer: Viewer, id: string): Promise<{ body: SimilarResponse; shared: boolean }> {
      const cached = similarCache.get(id);
      if (cached) return { body: cached, shared: true };
      const pick = await loadVisible(viewer, id);
      if (!isPickKind(pick.kind)) return { body: { picks: [] }, shared: false };
      const tags = storedCategories(pick.categories);
      const base = { status: "published" as const, order: "best" as const, limit: SIMILAR_SCAN };
      // Picks sharing a tag first; then the rest of the kind, to fill up when few share one.
      const [tagged, sameKind] = await Promise.all([
        tags.length ? storage.listPicks({ ...base, include: [{ kind: pick.kind, categories: tags }] }) : Promise.resolve([]),
        storage.listPicks({ ...base, kind: pick.kind }),
      ]);
      const body = { picks: rankSimilar(pick, [...tagged, ...sameKind]).map(toPickDto) };
      const shared = pick.status === "published";
      if (shared) similarCache.set(id, body);
      return { body, shared };
    },

    /**
     * The items before and after this one in feed order, for Previous / Next on its page: published
     * picks of the same type that share `category` (one of its tags; otherwise its first tag), or
     * the whole type when it has no tags.
     */
    async adjacent(viewer: Viewer, id: string, category?: string | null, order: FeedSort = "best"): Promise<AdjacentResponse> {
      const pick = await loadVisible(viewer, id);
      const tags = isPickKind(pick.kind) ? storedCategories(pick.categories) : [];
      const tag = category && tags.includes(category) ? category : (tags[0] ?? null);
      if (!isPickKind(pick.kind) || pick.status !== "published") return { kind: pick.kind, category: tag, prev: null, next: null };
      const scope = { kind: pick.kind, category: tag };
      const anchor = { id: pick.id, date_created: pick.date_created, completeness: completenessOf(pick), like_count: pick.like_count ?? 0, title: pick.title };
      const [prev, next] = await Promise.all([storage.adjacentPick(scope, anchor, "prev", order), storage.adjacentPick(scope, anchor, "next", order)]);
      const brief = (r: PickRow | null) => (r ? { id: r.id, title: r.title } : null);
      return { kind: pick.kind, category: tag, prev: brief(prev), next: brief(next) };
    },

    /** The feed's spotlight: trending this week, the newest and the most loved, published only. */
    async sections(): Promise<FeedSectionsResponse> {
      const cached = sectionsCache.get("all");
      if (cached) return cached;
      const since = new Date(now() - TRENDING_DAYS * 86_400_000).toISOString();
      const [weekLikes, weekComments, allLikes] = await Promise.all([
        countsOf("likes", since),
        countsOf("comments", since),
        countsOf("likes", null),
      ]);
      const score = new Map(weekLikes);
      for (const [id, n] of weekComments) score.set(id, (score.get(id) ?? 0) + n * COMMENT_WEIGHT);
      const trendingIds = topIds(score, weekLikes);
      const lovedIds = topIds(allLikes, allLikes);
      const ids = [...new Set([...trendingIds, ...lovedIds])];
      const published = { status: "published" as const };
      const [counted, newest, withPicture] = await Promise.all([
        ids.length ? storage.listPicks({ ...published, ids, limit: ids.length }) : Promise.resolve([]),
        storage.listPicks({ ...published, order: "newest", limit: SECTION_SIZE * 2 }),
        // Tops up a quiet week, so trending is never a short list.
        storage.listPicks({ ...published, hasImage: true, order: "newest", limit: SECTION_SIZE * 2 }),
      ]);
      const byId = new Map(counted.filter(hasKnownKind).map((r) => [r.id, r]));
      const item = (row: PickRow, likes = 0, comments = 0): SectionItem => ({ pick: toPickDto(row), likes, comments });

      const trending = trendingIds.flatMap((id) => (byId.has(id) ? [item(byId.get(id)!, weekLikes.get(id), weekComments.get(id))] : []));
      for (const row of withPicture.filter(hasKnownKind)) {
        if (trending.length >= SECTION_SIZE) break;
        if (!trending.some((t) => t.pick.id === row.id)) trending.push(item(row, weekLikes.get(row.id), weekComments.get(row.id)));
      }
      const body: FeedSectionsResponse = {
        trending: trending.slice(0, SECTION_SIZE),
        fresh: newest.filter(hasKnownKind).slice(0, SECTION_SIZE).map((r) => item(r)),
        loved: lovedIds.flatMap((id) => (byId.has(id) ? [item(byId.get(id)!, allLikes.get(id))] : [])).slice(0, SECTION_SIZE),
      };
      sectionsCache.set("all", body);
      return body;
    },

    async feed(
      kind: PickKind | undefined,
      page: number,
      category?: string,
      show?: string,
      myOneOnly = false,
      find: { text?: string; hasImage?: boolean; hasLink?: boolean } = {},
      order: FeedSort = "best",
      preview = false,
    ) {
      if (category && (!kind || !isCategoryOf(kind, category))) throw badRequest("Unknown category");
      const query = feedQuery(kind, category, show, myOneOnly, find);
      // Signed out: the first results only, however the request pages.
      if (preview) {
        if (page > 1) throw unauthorized();
        const [rows, total] = await Promise.all([storage.listPicks({ ...query, order, limit: ANON_PREVIEW_LIMIT }), storage.countPicks(query)]);
        return { picks: rows.filter(hasKnownKind).map(toPickDto), page: 1, hasMore: false, total, preview: true } satisfies FeedResponse;
      }
      // How many match in all comes with page 1 only: later pages don't repeat the count.
      const [rows, total] = await Promise.all([
        storage.listPicks({ ...query, order, limit: FEED_PAGE_SIZE + 1, offset: (page - 1) * FEED_PAGE_SIZE }),
        page === 1 ? storage.countPicks(query) : Promise.resolve(undefined),
      ]);
      const out: FeedResponse = { picks: rows.slice(0, FEED_PAGE_SIZE).filter(hasKnownKind).map(toPickDto), page, hasMore: rows.length > FEED_PAGE_SIZE };
      if (total !== undefined) out.total = total;
      return out;
    },

    /** A member's page: one page of their picks, how many in all, and (on page 1) their ones. */
    async profile(member: MemberRow, viewer: Viewer, page: number) {
      const status = viewer?.id === member.id ? undefined : ("published" as const);
      const [rows, total, ones] = await Promise.all([
        storage.listPicks({ memberId: member.id, status, order: "best", limit: FEED_PAGE_SIZE + 1, offset: (page - 1) * FEED_PAGE_SIZE }),
        storage.countPicks({ memberId: member.id, status }),
        page === 1 ? storage.listPicks({ memberId: member.id, status, myOneOnly: true, limit: 100 }) : Promise.resolve([]),
      ]);
      return {
        picks: rows.slice(0, FEED_PAGE_SIZE).filter(hasKnownKind).map(toPickDto),
        page,
        hasMore: rows.length > FEED_PAGE_SIZE,
        total,
        ones: ones.filter(hasKnownKind).map(toPickDto),
      };
    },

    /** "My picks": one page of everything the member shared (drafts included); on page 1, how many of each kind. */
    async mine(member: MemberRow, { page, kind, status, q }: MyPicksQuery): Promise<MyPicksResponse> {
      const words = q?.trim() || undefined;
      const narrowed = { memberId: member.id, kind, status, text: words };
      const [rows, total, counts] = await Promise.all([
        storage.listPicks({ ...narrowed, limit: FEED_PAGE_SIZE + 1, offset: (page - 1) * FEED_PAGE_SIZE }),
        storage.countPicks(narrowed),
        page === 1 ? storage.countPicksByKind({ memberId: member.id }) : Promise.resolve({}),
      ]);
      return {
        picks: rows.slice(0, FEED_PAGE_SIZE).filter(hasKnownKind).map(toPickDto),
        page,
        hasMore: rows.length > FEED_PAGE_SIZE,
        total,
        counts: Object.fromEntries(Object.entries(counts).filter(([k]) => isPickKind(k))),
      };
    },

    async get(viewer: Viewer, id: string) {
      const pick = await storage.getPick(id);
      if (!pick || !hasKnownKind(pick) || !canViewPick(viewer, pick)) throw notFound("Thing not found");
      return toPickDto(pick);
    },

    async create(member: MemberRow, input: PickCreateInput) {
      const data = shapePickCreate(member.id, input);
      if (data.categories) data.categories = assertCategoriesOf(data.kind, storedCategories(data.categories));
      if (data.images?.length) await assertImagesAttachable(storage, data.images, member.id);
      data.completeness = completenessOf(data);
      Object.assign(data, await translationOf(data));
      const created = toPickDto(await storage.createPick(data));
      forgetLists();
      return created;
    },

    async update(member: MemberRow, id: string, input: PickUpdateInput) {
      return applyUpdate(await loadEditable(member, id), input);
    },

    /** An approved suggestion: change-requests.ts decided who may approve it. */
    applyApprovedChange: (current: PickRow, input: PickUpdateInput) => applyUpdate(current, input),

    /** Not exported as a route: the approve path reads the pick through here. */
    loadVisible,

    /**
     * Make a published pick its member's one for exactly `slots`. A slot another of their
     * picks held moves here, and that pick keeps it as "previously".
     */
    async setMyOne(member: MemberRow, id: string, slots: string[]) {
      if ((await storage.pendingMigration()).includes(`otts_picks.my_one`)) {
        throw new AppError(503, "not_available", "Marking your one isn't available yet — try again shortly");
      }
      const current = await loadVisible(member, id);
      // Only the person who shared it decides what it's their one for — not an editor or admin.
      if (!isOwner(member, current)) throw forbidden("Only the person who shared this can mark it as their one");
      if (current.status !== "published") throw badRequest("Publish it first: only shared things can be your one");
      const categories = storedCategories(current.categories);
      const foreign = slots.filter((s) => !isMyOneSlot(current.kind, categories, s));
      if (foreign.length) throw badRequest(`Not one of this thing's tags: ${foreign.join(", ")}`);

      const holder = (r: PickRow): MyOneHolder => ({
        id: r.id,
        title: r.title,
        my_one: storedCategories(r.my_one),
        former_my_one: storedCategories(r.former_my_one),
      });
      const others = await storage.listPicks({ memberId: current.member.id, kind: current.kind, limit: 200 });
      const plan = planMyOne(holder(current), keepMyOne(current.kind, categories, slots), others.map(holder));
      // The others first: if a write fails midway, a slot is briefly empty rather than held twice.
      for (const d of plan.displaced) await storage.updatePick(d.id, { my_one: d.my_one, former_my_one: d.former_my_one });
      const saved = await storage.updatePick(id, plan.target);
      forgetLists();
      return { pick: toPickDto(saved), replaced: plan.displaced.map((d) => ({ id: d.id, title: d.title, slots: d.lost })) };
    },

    async remove(member: MemberRow, id: string) {
      const pick = await loadVisible(member, id);
      if (!canDeletePick(member, pick)) throw forbidden("Only the person who shared this can delete it");
      await closePendingRequests(storage, pick.id, member.id, "The item was deleted");
      await deletePickAndImages(pick);
    },

    /** Delete a pick a removal request was approved for (the reviewer's right was checked there). */
    removeApproved: (pick: PickRow) => deletePickAndImages(pick),
  };
}
export type PickService = ReturnType<typeof createPickService>;
