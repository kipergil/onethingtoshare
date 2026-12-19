/**
 * THE ONLY module that talks to Directus. Typed per collection.
 * Every call goes through SchemaGuard so a deploy that outruns a schema
 * migration degrades instead of failing.
 */
import { aggregate, createItem, deleteFile, deleteItem, readFile, readFolders, readItem, readItems, updateItem, uploadFiles } from "@directus/sdk";
import type { ChangeRequestStatus, ChangeRequestType, FeedSort, MemberRole, PickKind, PickStatus } from "../shared/enums.js";
import type { AllowedImageType } from "../shared/images.js";
import { createDirectusClient, createFieldProbe, isDirectusResponseError, type DirectusClient } from "./lib/directus.js";
import { SchemaGuard } from "./lib/schema-guard.js";
import { STORE_LOGO_PATH } from "../shared/stores.js";
import { foldText, SEARCHED_FIELDS, searchTextOf } from "../shared/search-text.js";

// A cover that is a real picture, not a supermarket logo standing in for one (shared/stores.ts).
const REAL_COVER = { _and: [{ image_url: { _nempty: true } }, { image_url: { _ncontains: STORE_LOGO_PATH } }] };

export const COLLECTIONS = {
  members: "otts_members",
  picks: "otts_picks",
  likes: "otts_likes",
  dislikes: "otts_dislikes",
  comments: "otts_comments",
  changeRequests: "otts_change_requests",
  collections: "otts_collections",
} as const;

/** The like's unique key: one like per member per pick, enforced by the database. */
export const likeKey = (pickId: string, memberId: string) => `${pickId}:${memberId}`;

/** The Directus file folder holding this app's uploads (created by schema:apply). */
export const FILE_FOLDER_NAME = "onethingtoshare";

/** Marks who uploaded a file, so a member can only attach their own uploads. */
export const ownerTag = (memberId: string) => `otts-member:${memberId}`;

export interface MemberRow {
  id: string;
  external_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
  /** Private: only ever returned to the member themselves. */
  email?: string | null;
  is_admin: boolean;
  /** Absent before the field's migration; is_admin counts as admin whatever this says. */
  role?: MemberRole | null;
  /** csv: Directus gives an array (older rows null). */
  feed_filters?: string[] | string | null;
}

export interface PickMemberRef {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface PickRow {
  id: string;
  member: PickMemberRef;
  kind: PickKind;
  title: string;
  creator: string | null;
  note: string | null;
  link_url: string | null;
  image_url?: string | null;
  images?: string[] | null;
  /** Directus returns a csv field as an array; older rows may hold null or "". */
  categories?: string[] | string | null;
  /** "My one" slots this pick holds ("*" = overall, else a category value); csv like categories. */
  my_one?: string[] | string | null;
  /** Slots it held until another pick took them. */
  former_my_one?: string[] | string | null;
  /** 0–2: a picture and a link (shared/completeness.ts). Written by the app; not read back. */
  completeness?: number | null;
  /** How many members like it; kept up to date by the app for sorting. */
  like_count?: number | null;
  /** Translations made by Claude: Turkish for an English original, English for a Turkish one. */
  title_tr?: string | null;
  note_tr?: string | null;
  title_en?: string | null;
  note_en?: string | null;
  /** Folded text search matches (shared/search-text.ts). Written by the app; not read back. */
  search_text?: string | null;
  status: PickStatus;
  date_created: string;
  date_updated: string | null;
}

export interface LikeRow {
  id: string;
  /** The liking member's id. */
  member: string;
}

export interface CommentRow {
  id: string;
  /** The commented pick's id. */
  pick: string;
  body: string;
  date_created: string;
  member: PickMemberRef;
}

export interface ChangeRequestRow {
  id: string;
  /** "edit" (the default) or "removal". Absent before the field's migration. */
  type?: ChangeRequestType | null;
  /** Null once the pick is removed; pick_title keeps its name. */
  pick: { id: string; title: string; kind: PickKind } | null;
  pick_title?: string | null;
  /** Who suggested it. */
  member: PickMemberRef;
  /** Whose pick it is. */
  owner: { id: string; username: string } | null;
  changes: Record<string, unknown>;
  before: Record<string, unknown> | null;
  message: string | null;
  status: ChangeRequestStatus;
  reviewer: { id: string; username: string } | null;
  review_note: string | null;
  date_reviewed: string | null;
  date_created: string;
}

export interface ChangeRequestWrite {
  pick: string;
  member: string;
  owner: string;
  type: ChangeRequestType;
  pick_title: string;
  changes: Record<string, unknown>;
  before: Record<string, unknown>;
  message: string | null;
  status: "pending";
}

export interface ChangeRequestQuery {
  status?: ChangeRequestStatus;
  /** Only requests on this member's picks. */
  ownerId?: string;
  /** Only requests this member made. */
  memberId?: string;
  pickId?: string;
  limit: number;
  offset?: number;
}

export interface MemberQuery {
  /** Words in the username or name. */
  text?: string;
  /** Only editors and admins (is_admin included). */
  staffOnly?: boolean;
  limit: number;
}

export interface CommentWrite {
  pick: string;
  member: string;
  body: string;
}

export type MemberCreate = Pick<MemberRow, "external_user_id" | "username"> &
  Partial<Pick<MemberRow, "display_name" | "avatar_url" | "bio">>;
export type MemberPatch = Partial<Omit<MemberRow, "id" | "external_user_id">>;

export type PickWrite = Omit<PickRow, "id" | "member" | "date_created" | "date_updated"> & { member: string };
export type PickPatch = Partial<Omit<PickWrite, "member">>;

/** A curated collection: a saved feed search that editors manage in Directus. */
export interface PickStamp {
  id: string;
  date_created: string;
  date_updated: string | null;
}

export interface CollectionRow {
  id: string;
  status: string;
  position: number | null;
  slug: string;
  emoji: string | null;
  title: string;
  title_tr: string | null;
  description: string | null;
  description_tr: string | null;
  q: string | null;
  types: string | null;
  with_image: boolean | null;
  with_link: boolean | null;
  sort: string | null;
  featured: boolean | null;
  date_created?: string | null;
}

const COLLECTION_FIELDS = ["id", "status", "position", "slug", "emoji", "title", "title_tr", "description", "description_tr", "q", "types", "with_image", "with_link", "sort", "featured", "date_created"];

export interface PickQuery {
  memberId?: string;
  /** Leave out this member's picks. */
  notMemberId?: string;
  /** Only these picks. */
  ids?: string[];
  kind?: PickKind;
  /** Only picks tagged with this category value. */
  category?: string;
  /** A member's feed choice: picks of these kinds, each narrowed to any of its tags when some are given. */
  include?: Array<{ kind: PickKind; categories: string[] }>;
  /** Only picks that are someone's "one" for something. */
  myOneOnly?: boolean;
  status?: PickStatus;
  /** Words to find in the title, maker or note (case-insensitive). */
  text?: string;
  /** Only picks with a picture (a link picture or an uploaded photo). */
  hasImage?: boolean;
  /** Only picks with a link. */
  hasLink?: boolean;
  /** "best": the most complete first (a picture and a link), then newest. Default: newest first. */
  order?: FeedSort;
  limit: number;
  offset?: number;
}

export interface StoredImage {
  id: string;
  /** The uploading member's id, from the owner tag; null when the file carries none. */
  ownerId: string | null;
}

export interface ImageStream {
  body: ReadableStream<Uint8Array>;
  contentType: string;
  contentLength: string | null;
}

export interface Storage {
  findMemberByExternalId(externalId: string): Promise<MemberRow | null>;
  findMemberById(id: string): Promise<MemberRow | null>;
  findMemberByUsername(username: string): Promise<MemberRow | null>;
  createMember(data: MemberCreate): Promise<MemberRow>;
  updateMember(id: string, patch: MemberPatch): Promise<MemberRow>;
  deleteMember(id: string): Promise<void>;
  /** Posts a feedback-widget message to the shared `feedback` collection as Directus's public role (no token: the app's token has no access to it). */
  sendFeedback(record: Record<string, unknown>): Promise<void>;
  listPicks(q: PickQuery): Promise<PickRow[]>;
  /**
   * The published pick just before ("prev") or after ("next") `anchor` in the feed's `order`
   * (default "best"), among picks of `kind` — and tagged `category`, when given.
   */
  adjacentPick(
    scope: { kind: PickKind; category?: string | null },
    anchor: { id: string; date_created: string; completeness: number; like_count: number; title: string },
    dir: "prev" | "next",
    order?: FeedSort,
  ): Promise<PickRow | null>;
  /** Stores how many members like a pick (for sorting); a no-op until the field exists. */
  setLikeCount(id: string, count: number): Promise<void>;
  /** How many picks match (only member / status / kind filters, which every schema version has). */
  countPicks(q: Omit<PickQuery, "limit" | "offset" | "order">): Promise<number>;
  /** How many picks of each kind match (kinds with none are absent). */
  countPicksByKind(q: Omit<PickQuery, "limit" | "offset" | "order">): Promise<Record<string, number>>;
  /** Published collections (otts_collections), in their order. Ask hasCollection first. */
  listCollections(): Promise<CollectionRow[]>;
  /** Every published pick's id and dates, newest first: just enough for the sitemap. */
  listPickStamps(): Promise<PickStamp[]>;
  getPick(id: string): Promise<PickRow | null>;
  createPick(data: PickWrite): Promise<PickRow>;
  updatePick(id: string, patch: PickPatch): Promise<PickRow>;
  deletePick(id: string): Promise<void>;
  /** Stores an upload in the app's file folder, tagged with its owner. Returns the file id. */
  uploadImage(data: Uint8Array, type: AllowedImageType, ownerId: string): Promise<string>;
  /** The app's file with this id, or null (missing, or not in the app's folder). */
  getImage(id: string): Promise<StoredImage | null>;
  /** The image bytes, resized to `width` when given. Null when it isn't the app's file. */
  readImage(id: string, width?: number): Promise<ImageStream | null>;
  deleteImage(id: string): Promise<void>;
  /** Whether a collection added by a recent migration exists yet. */
  hasCollection(collection: string): Promise<boolean>;
  listLikes(pickId: string): Promise<LikeRow[]>;
  /** Ids of the picks a member likes, most recently liked first. */
  listLikedPickIds(memberId: string, limit: number): Promise<string[]>;
  /** Adds the like; "exists" when this member already likes the pick (never a duplicate row). */
  createLike(pickId: string, memberId: string): Promise<"created" | "exists">;
  deleteLike(pickId: string, memberId: string): Promise<void>;
  /** Dislikes work like likes (one per member per pick), in their own collection. */
  listDislikes(pickId: string): Promise<LikeRow[]>;
  createDislike(pickId: string, memberId: string): Promise<"created" | "exists">;
  deleteDislike(pickId: string, memberId: string): Promise<void>;
  /**
   * How many likes or comments each pick got, made on or after `since` (ISO) or ever when null.
   * Picks with none are left out.
   */
  countByPick(what: "likes" | "comments", since: string | null): Promise<Map<string, number>>;
  listComments(pickId: string): Promise<CommentRow[]>;
  getComment(id: string): Promise<CommentRow | null>;
  createComment(data: CommentWrite): Promise<CommentRow>;
  deleteComment(id: string): Promise<void>;
  listChangeRequests(q: ChangeRequestQuery): Promise<ChangeRequestRow[]>;
  countChangeRequests(q: Omit<ChangeRequestQuery, "limit" | "offset">): Promise<number>;
  getChangeRequest(id: string): Promise<ChangeRequestRow | null>;
  createChangeRequest(data: ChangeRequestWrite): Promise<ChangeRequestRow>;
  updateChangeRequest(id: string, patch: Partial<Pick<ChangeRequestRow, "status" | "review_note" | "date_reviewed">> & { reviewer?: string }): Promise<ChangeRequestRow>;
  listMembers(q: MemberQuery): Promise<MemberRow[]>;
  /** "collection.field" for each optional field the live schema lacks, and each missing collection. */
  pendingMigration(): Promise<string[]>;
  /** Throws when Directus cannot be reached. */
  ping(): Promise<void>;
}

const MEMBER_FIELDS = [
  "id",
  "external_user_id",
  "username",
  "display_name",
  "avatar_url",
  "bio",
  "email",
  "is_admin",
  "role",
  "feed_filters",
] as const;

const PICK_FIELDS = [
  "id",
  "kind",
  "title",
  "creator",
  "note",
  "link_url",
  "image_url",
  "images",
  "categories",
  "my_one",
  "former_my_one",
  "like_count",
  "title_tr",
  "note_tr",
  "title_en",
  "note_en",
  "status",
  "date_created",
  "date_updated",
  "member.id",
  "member.username",
  "member.display_name",
  "member.avatar_url",
] as const;

const COMMENT_FIELDS = ["id", "pick", "body", "date_created", "member.id", "member.username", "member.display_name", "member.avatar_url"] as const;

const CHANGE_FIELDS = [
  "id",
  "type",
  "pick_title",
  "changes",
  "before",
  "message",
  "status",
  "review_note",
  "date_reviewed",
  "date_created",
  "pick.id",
  "pick.title",
  "pick.kind",
  "member.id",
  "member.username",
  "member.display_name",
  "member.avatar_url",
  "owner.id",
  "owner.username",
  "reviewer.id",
  "reviewer.username",
] as const;

/** At most this many comments are read per pick. */
export const MAX_COMMENTS_READ = 200;

/** A fresh, mutable copy per call — the guard prunes in place. */
const memberFields = () => [...MEMBER_FIELDS] as string[];
const pickFields = () => [...PICK_FIELDS] as string[];


type Filter = Record<string, unknown>;

/** One key of a feed order: the field, and whether it runs high to low. */
export interface SortKey {
  field: "completeness" | "like_count" | "title" | "date_created";
  desc: boolean;
}

/**
 * The keys of a feed order, before the final id (high to low) that settles ties. A key whose field
 * Directus doesn't have yet is left out, so the read doesn't fail: the order then falls back on the rest.
 */
export function sortKeys(order: FeedSort | undefined, missing: ReadonlySet<string>): SortKey[] {
  const newest: SortKey = { field: "date_created", desc: true };
  const keys: Record<FeedSort, SortKey[]> = {
    best: [{ field: "completeness", desc: true }, newest],
    title: [{ field: "title", desc: false }, newest],
    newest: [newest],
    oldest: [{ field: "date_created", desc: false }],
    most_liked: [{ field: "like_count", desc: true }, newest],
    least_liked: [{ field: "like_count", desc: false }, newest],
  };
  return keys[order ?? "newest"].filter((k) => !missing.has(k.field));
}

/** A Directus sort list for those keys, id last (high to low) so every pick has one place. */
export const sortList = (keys: SortKey[]): string[] => [...keys.map((k) => (k.desc ? `-${k.field}` : k.field)), "-id"];
const and = (...parts: Array<Filter | null | undefined | false>): Filter | undefined => {
  const kept = parts.filter(Boolean) as Filter[];
  return kept.length ? { _and: kept } : undefined;
};

function isNotUnique(err: unknown): boolean {
  const errors = (err as { errors?: Array<{ extensions?: { code?: string } }> }).errors;
  return isDirectusResponseError(err) && !!errors?.some((e) => e.extensions?.code === "RECORD_NOT_UNIQUE");
}

function isNotFound(err: unknown): boolean {
  if (!isDirectusResponseError(err)) return false;
  const status = (err as { response?: { status?: number } }).response?.status;
  return status === 404 || status === 403;
}

export function createStorage(opts: { url: string; token: string; client?: DirectusClient; guard?: SchemaGuard }): Storage {
  const client = opts.client ?? createDirectusClient(opts.url, opts.token);
  const guard = opts.guard ?? new SchemaGuard({ probe: createFieldProbe(client) });
  // The SDK's collection typing is schema-generic; we keep our own row types instead.
  const req = <T>(cmd: unknown) => client.request(cmd as never) as Promise<T>;

  const M = COLLECTIONS.members;
  const P = COLLECTIONS.picks;
  const L = COLLECTIONS.likes;
  const C = COLLECTIONS.comments;
  const CR = COLLECTIONS.changeRequests;
  const changeFilter = (q: Omit<ChangeRequestQuery, "limit" | "offset">) => {
    const parts = [
      q.status ? { status: { _eq: q.status } } : null,
      q.ownerId ? { owner: { _eq: q.ownerId } } : null,
      q.memberId ? { member: { _eq: q.memberId } } : null,
      q.pickId ? { pick: { _eq: q.pickId } } : null,
    ].filter(Boolean);
    return parts.length ? { _and: parts } : undefined;
  };

  /** Likes and dislikes share one shape: a row per member per pick, made unique by `key`. */
  function reactions(collection: string) {
    async function find(pickId: string, memberId: string): Promise<LikeRow | null> {
      const rows = await req<LikeRow[]>(
        readItems(collection as never, { fields: ["id", "member"], filter: { key: { _eq: likeKey(pickId, memberId) } }, limit: 1 } as never),
      );
      return rows[0] ?? null;
    }
    return {
      list: (pickId: string) =>
        req<LikeRow[]>(readItems(collection as never, { fields: ["id", "member"], filter: { pick: { _eq: pickId } }, limit: -1 } as never)),
      async create(pickId: string, memberId: string): Promise<"created" | "exists"> {
        // Sent once, never retried. The unique key makes a double tap (or a race) a no-op, not a second row.
        try {
          await req(createItem(collection as never, { pick: pickId, member: memberId, key: likeKey(pickId, memberId) } as never, { fields: ["id"] } as never));
          return "created";
        } catch (err) {
          if (isNotUnique(err)) return "exists";
          throw err;
        }
      },
      async remove(pickId: string, memberId: string): Promise<void> {
        const row = await find(pickId, memberId);
        if (!row) return;
        try {
          await req(deleteItem(collection as never, row.id));
        } catch (err) {
          if (!isNotFound(err)) throw err;
        }
      },
    };
  }
  const likes = reactions(L);
  const dislikes = reactions(COLLECTIONS.dislikes);

  async function findOneMember(filter: Filter): Promise<MemberRow | null> {
    const rows = await guard.run(M, memberFields(), (fields) =>
      req<MemberRow[]>(readItems(M as never, { fields, filter, limit: 1 } as never)),
    );
    return rows[0] ?? null;
  }

  function pickFilter(q: Omit<PickQuery, "limit">, opts: { noImagesColumn?: boolean; noSearchText?: boolean } = {}): Filter | undefined {
    return and(
      q.text ? textFilter(q.text, !opts.noSearchText) : null,
      q.hasLink ? { link_url: { _nempty: true } } : null,
      // `images` is a JSON column: Directus allows _nnull on it but not _nempty, so an emptied list is
      // stored as null (payload.ts) to keep this exact.
      // A supermarket logo standing in for a photo (shared/stores.ts) is not "a picture".
      q.hasImage ? (opts.noImagesColumn ? REAL_COVER : { _or: [REAL_COVER, { images: { _nnull: true } }] }) : null,
      q.memberId ? { member: { _eq: q.memberId } } : null,
      q.notMemberId ? { member: { _neq: q.notMemberId } } : null,
      q.ids ? { id: { _in: q.ids } } : null,
      q.kind ? { kind: { _eq: q.kind } } : null,
      // A csv field is text: _contains is a substring match, which is exact because no category
      // value contains another within a kind (shared/categories.test.ts), and kind is filtered too.
      q.category ? { categories: { _contains: q.category } } : null,
      q.include ? includeFilter(q.include) : null,
      q.myOneOnly ? { my_one: { _nempty: true } } : null,
      q.status ? { status: { _eq: q.status } } : null,
    );
  }

  /**
   * Fit a pick query to the fields Directus has right now (a filter naming a missing field fails
   * the whole request). null: nothing can match yet.
   */
  async function settle<Q extends Omit<PickQuery, "limit">>(q: Q): Promise<{ q: Q; noImagesColumn: boolean; noSearchText: boolean } | null> {
    // Before "my one" exists, no pick is anyone's one.
    if (q.myOneOnly && (await guard.missingFields(P)).has("my_one")) return null;
    // Before the migration adds categories, nothing can carry one.
    if ((q.category || q.include?.some((i) => i.categories.length)) && (await guard.missingFields(P)).has("categories")) {
      if (q.category) return null;
      // A feed narrowed to some tags shows those kinds whole until tags exist.
      q = { ...q, include: q.include!.map((i) => ({ kind: i.kind, categories: [] })) };
    }
    const noImagesColumn = q.hasImage ? (await guard.missingFields(P)).has("images") : false;
    const noSearchText = q.text ? (await guard.missingFields(P)).has("search_text") : false;
    return { q, noImagesColumn, noSearchText };
  }

  /**
   * Every word must be found. In the search text (lowercase, plain letters, both languages and the
   * tags) when Directus has it, so "sucugu" finds "Sucuğu"; also in the title, maker or note as
   * typed, which covers a pick whose search text isn't filled in yet.
   */
  function textFilter(text: string, withSearchText: boolean): Filter {
    const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 8);
    return {
      _and: words.map((w) => {
        const folded = foldText(w);
        return {
          _or: [
            ...(withSearchText && folded ? [{ search_text: { _contains: folded } }] : []),
            { title: { _icontains: w } },
            { creator: { _icontains: w } },
            { note: { _icontains: w } },
          ],
        };
      }),
    };
  }

  function includeFilter(include: NonNullable<PickQuery["include"]>): Filter {
    const whole = include.filter((i) => i.categories.length === 0).map((i) => i.kind);
    const narrowed = include.filter((i) => i.categories.length > 0);
    return {
      _or: [
        ...(whole.length ? [{ kind: { _in: whole } }] : []),
        ...narrowed.map((i) => ({
          _and: [{ kind: { _eq: i.kind } }, { _or: i.categories.map((c) => ({ categories: { _contains: c } })) }],
        })),
      ],
    };
  }

  // The folder id is looked up once per process (by name) and reused.
  let folderId: Promise<string> | null = null;
  function fileFolder(): Promise<string> {
    folderId ??= req<Array<{ id: string }>>(
      readFolders({ fields: ["id"], filter: { name: { _eq: FILE_FOLDER_NAME }, parent: { _null: true } }, limit: 1 } as never),
    ).then((rows) => {
      if (!rows[0]) throw new Error(`Directus has no "${FILE_FOLDER_NAME}" file folder — run directus:schema:apply`);
      return rows[0].id;
    });
    folderId.catch(() => (folderId = null)); // a failed lookup is retried next time
    return folderId;
  }
  const baseUrl = opts.url.replace(/\/+$/, "");

  async function getImage(id: string): Promise<StoredImage | null> {
    try {
      const file = await req<{ id: string; folder: string | null; description: string | null }>(
        readFile(id, { fields: ["id", "folder", "description"] } as never),
      );
      if (file.folder !== (await fileFolder())) return null;
      const owner = /^otts-member:(.+)$/.exec(file.description ?? "")?.[1] ?? null;
      return { id: file.id, ownerId: owner };
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  return {
    findMemberByExternalId: (externalId) => findOneMember({ external_user_id: { _eq: externalId } }),
    findMemberByUsername: (username) => findOneMember({ username: { _eq: username } }),

    async findMemberById(id) {
      try {
        return await guard.run(M, memberFields(), (fields) => req<MemberRow>(readItem(M as never, id, { fields } as never)));
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },

    async createMember(data) {
      return guard.create(M, memberFields(), { ...data }, (fields, payload) =>
        req<MemberRow>(createItem(M as never, payload as never, { fields } as never)),
      );
    },

    async updateMember(id, patch) {
      const payload: Record<string, unknown> = { ...patch };
      return guard.run(
        M,
        memberFields(),
        (fields) => req<MemberRow>(updateItem(M as never, id, payload as never, { fields } as never)),
        payload,
      );
    },

    async deleteMember(id) {
      await req(deleteItem(M as never, id));
    },

    async sendFeedback(record) {
      // A create is never retried (it could duplicate the message).
      const res = await fetch(`${opts.url.replace(/\/+$/, "")}/items/feedback`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(record),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Directus refused the feedback (HTTP ${res.status})`);
    },

    async listPicks(query) {
      const settled = await settle(query);
      if (!settled) return [];
      const { q, noImagesColumn, noSearchText } = settled;
      // Sorting by a field Directus doesn't have yet would fail the read: sortKeys leaves it out.
      // id last: picks imported together can share a creation time, and prev/next needs one exact order.
      const sort = sortList(sortKeys(q.order, await guard.missingFields(P)));
      return guard.run(P, pickFields(), (fields) =>
        req<PickRow[]>(
          readItems(P as never, {
            fields,
            filter: pickFilter(q, { noImagesColumn, noSearchText }),
            sort,
            limit: q.limit,
            offset: q.offset ?? 0,
          } as never),
        ),
      );
    },

    async adjacentPick(scope, anchor, dir, order = "best") {
      const keys = sortKeys(order, await guard.missingFields(P));
      const scoped = scope.category ? { include: [{ kind: scope.kind, categories: [scope.category] }] } : { kind: scope.kind };
      const base = pickFilter({ status: "published", ...scoped });
      const value = (k: SortKey) => (k.field === "like_count" || k.field === "completeness" ? (anchor[k.field] ?? 0) : anchor[k.field]);
      const same = keys.map((k) => ({ [k.field]: { _eq: value(k) } }));
      const read = (filter: Filter | undefined, sort: string[], limit: number) =>
        guard.run(P, pickFields(), (fields) => req<PickRow[]>(readItems(P as never, { fields, filter, sort, limit } as never)));

      // Picks tied with this one on every key sit in id order (Directus can sort ids but not
      // compare them, so the tie is settled here).
      const tied = await read(and(base, ...same), ["-id"], -1);
      const at = tied.findIndex((r) => r.id === anchor.id);
      const inTie = at < 0 ? undefined : tied[dir === "next" ? at + 1 : at - 1];
      if (inTie) return inTie;

      // Otherwise the nearest pick strictly further down ("next") or up ("prev") the feed: for
      // keys k1, k2…: (k1 past it) or (k1 equal and k2 past it) or …, "past" following each key's direction.
      const past = (k: SortKey) => ((dir === "next") === k.desc ? "_lt" : "_gt");
      const after: Filter = {
        _or: keys.map((k, i) => ({ _and: [...same.slice(0, i), { [k.field]: { [past(k)]: value(k) } }] })),
      };
      // The nearest above the tie group is the last of its own tie in feed order: the lowest id.
      const sort = dir === "next" ? sortList(keys) : sortList(keys.map((k) => ({ ...k, desc: !k.desc }))).map((s) => (s === "-id" ? "id" : s));
      return (await read(and(base, after), sort, 1))[0] ?? null;
    },

    async setLikeCount(id, count) {
      if ((await guard.missingFields(P)).has("like_count")) return;
      await req(updateItem(P as never, id, { like_count: count } as never, { fields: ["id"] } as never));
    },

    async countPicks(query) {
      const settled = await settle(query);
      if (!settled) return 0;
      const filter = pickFilter(settled.q, { noImagesColumn: settled.noImagesColumn, noSearchText: settled.noSearchText });
      const rows = await req<Array<{ count: string | number }>>(aggregate(P as never, { aggregate: { count: "*" }, query: { filter } } as never));
      return Number(rows[0]?.count ?? 0);
    },

    async countPicksByKind(query) {
      const settled = await settle(query);
      if (!settled) return {};
      const filter = pickFilter(settled.q, { noImagesColumn: settled.noImagesColumn, noSearchText: settled.noSearchText });
      const rows = await req<Array<{ kind: string; count: string | number }>>(
        aggregate(P as never, { aggregate: { count: "*" }, groupBy: ["kind"], query: { filter } } as never),
      );
      return Object.fromEntries(rows.map((r) => [r.kind, Number(r.count)]));
    },

    async getPick(id) {
      try {
        return await guard.run(P, pickFields(), (fields) => req<PickRow>(readItem(P as never, id, { fields } as never)));
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },

    async createPick(data) {
      // The search text goes in with the pick (guard.create drops it while the field is missing).
      return guard.create(P, pickFields(), { ...data, search_text: searchTextOf(data) }, (fields, payload) =>
        req<PickRow>(createItem(P as never, payload as never, { fields } as never)),
      );
    },

    async updatePick(id, patch) {
      const payload: Record<string, unknown> = { ...patch };
      const row = await guard.run(
        P,
        pickFields(),
        (fields) => req<PickRow>(updateItem(P as never, id, payload as never, { fields } as never)),
        payload,
      );
      // Whatever search matches changed: store the new search text, from the pick as it now is.
      if (!("search_text" in patch) && SEARCHED_FIELDS.some((f) => f in patch) && !(await guard.missingFields(P)).has("search_text")) {
        await req(updateItem(P as never, id, { search_text: searchTextOf(row) } as never, { fields: ["id"] } as never));
      }
      return row;
    },

    async deletePick(id) {
      await req(deleteItem(P as never, id));
    },

    async uploadImage(data, type, ownerId) {
      const form = new FormData();
      // Directus reads the other fields before the file, so the file goes last.
      form.append("folder", await fileFolder());
      form.append("description", ownerTag(ownerId));
      form.append("file", new Blob([data], { type }), `upload.${type.split("/")[1]}`);
      const file = await req<{ id: string }>(uploadFiles(form, { fields: ["id"] } as never));
      return file.id;
    },

    getImage,

    async readImage(id, width) {
      if (!(await getImage(id))) return null;
      const params = new URLSearchParams({ format: "webp", quality: "82" });
      if (width) {
        params.set("width", String(width));
        params.set("withoutEnlargement", "true");
      }
      const res = await fetch(`${baseUrl}/assets/${encodeURIComponent(id)}?${params}`, {
        headers: { authorization: `Bearer ${opts.token}` },
      });
      if (res.status === 403 || res.status === 404) return null;
      if (!res.ok || !res.body) throw new Error(`Directus asset ${id} answered ${res.status}`);
      return { body: res.body, contentType: res.headers.get("content-type") ?? "image/webp", contentLength: res.headers.get("content-length") };
    },

    async deleteImage(id) {
      try {
        await req(deleteFile(id));
      } catch (err) {
        if (!isNotFound(err)) throw err;
      }
    },

    hasCollection: (collection) => guard.hasCollection(collection),

    listLikes: likes.list,
    createLike: likes.create,
    deleteLike: likes.remove,
    listDislikes: dislikes.list,
    createDislike: dislikes.create,
    deleteDislike: dislikes.remove,

    async listPickStamps() {
      return req<PickStamp[]>(
        readItems(COLLECTIONS.picks as never, {
          fields: ["id", "date_created", "date_updated"],
          filter: { status: { _eq: "published" } },
          sort: ["-date_created", "id"],
          limit: -1,
        } as never),
      );
    },
    async listCollections() {
      return req<CollectionRow[]>(
        readItems(COLLECTIONS.collections as never, {
          fields: COLLECTION_FIELDS,
          filter: { status: { _eq: "published" } },
          sort: ["position", "title"],
          limit: 200,
        } as never),
      );
    },

    async listLikedPickIds(memberId, limit) {
      const rows = await req<Array<{ pick: string | null }>>(
        readItems(L as never, { fields: ["pick"], filter: { member: { _eq: memberId } }, sort: ["-date_created"], limit } as never),
      );
      return rows.map((r) => r.pick).filter((id): id is string => !!id);
    },


    async countByPick(what, since) {
      const rows = await req<Array<{ pick: string | null; count: string | number }>>(
        aggregate((what === "likes" ? L : C) as never, {
          aggregate: { count: "*" },
          groupBy: ["pick"],
          query: { filter: since ? { date_created: { _gte: since } } : undefined, limit: -1 },
        } as never),
      );
      return new Map(rows.filter((r) => r.pick).map((r) => [r.pick!, Number(r.count)]));
    },

    async listComments(pickId) {
      return req<CommentRow[]>(
        readItems(C as never, {
          fields: [...COMMENT_FIELDS],
          filter: { pick: { _eq: pickId } },
          sort: ["date_created"],
          limit: MAX_COMMENTS_READ,
        } as never),
      );
    },

    async getComment(id) {
      try {
        return await req<CommentRow>(readItem(C as never, id, { fields: [...COMMENT_FIELDS] } as never));
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },

    async createComment(data) {
      return req<CommentRow>(createItem(C as never, { ...data } as never, { fields: [...COMMENT_FIELDS] } as never));
    },

    async deleteComment(id) {
      try {
        await req(deleteItem(C as never, id));
      } catch (err) {
        if (!isNotFound(err)) throw err;
      }
    },

    async listChangeRequests(q) {
      return guard.run(CR, [...CHANGE_FIELDS], (fields) =>
        req<ChangeRequestRow[]>(
          readItems(CR as never, { fields, filter: changeFilter(q), sort: ["-date_created"], limit: q.limit, offset: q.offset ?? 0 } as never),
        ),
      );
    },

    async countChangeRequests(q) {
      const rows = await req<Array<{ count: string | number }>>(aggregate(CR as never, { aggregate: { count: "*" }, query: { filter: changeFilter(q) } } as never));
      return Number(rows[0]?.count ?? 0);
    },

    async getChangeRequest(id) {
      try {
        return await guard.run(CR, [...CHANGE_FIELDS], (fields) => req<ChangeRequestRow>(readItem(CR as never, id, { fields } as never)));
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },

    async createChangeRequest(data) {
      // Never retried: the schema question is settled first (fields the live schema lacks are dropped),
      // because a create may insert and only then fail on the response projection.
      return guard.create(CR, [...CHANGE_FIELDS], { ...data }, (fields, payload) =>
        req<ChangeRequestRow>(createItem(CR as never, payload as never, { fields } as never)),
      );
    },

    async updateChangeRequest(id, patch) {
      const payload: Record<string, unknown> = { ...patch };
      return guard.run(CR, [...CHANGE_FIELDS], (fields) => req<ChangeRequestRow>(updateItem(CR as never, id, payload as never, { fields } as never)), payload);
    },

    async listMembers(q) {
      const missing = await guard.missingFields(M);
      const text = q.text?.trim();
      const parts: Record<string, unknown>[] = [];
      if (text) parts.push({ _or: [{ username: { _icontains: text } }, { display_name: { _icontains: text } }] });
      if (q.staffOnly) parts.push(missing.has("role") ? { is_admin: { _eq: true } } : { _or: [{ is_admin: { _eq: true } }, { role: { _in: ["editor", "admin"] } }] });
      return guard.run(M, memberFields(), (fields) =>
        req<MemberRow[]>(readItems(M as never, { fields, filter: parts.length ? { _and: parts } : undefined, sort: ["username"], limit: q.limit } as never)),
      );
    },

    pendingMigration: () => guard.pendingMigration(),

    async ping() {
      await req(readItems(M as never, { fields: ["id"], limit: 1 } as never));
    },
  };
}
