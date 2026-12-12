/**
 * THE ONLY module that talks to Directus. Typed per collection.
 * Every call goes through SchemaGuard so a deploy that outruns a schema
 * migration degrades instead of failing.
 */
import { createItem, deleteFile, deleteItem, readFile, readFolders, readItem, readItems, updateItem, uploadFiles } from "@directus/sdk";
import type { PickKind, PickStatus } from "../shared/enums.js";
import type { AllowedImageType } from "../shared/images.js";
import { createDirectusClient, createFieldProbe, isDirectusResponseError, type DirectusClient } from "./lib/directus.js";
import { SchemaGuard } from "./lib/schema-guard.js";

export const COLLECTIONS = { members: "otts_members", picks: "otts_picks" } as const;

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
  is_admin: boolean;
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
  status: PickStatus;
  date_created: string;
  date_updated: string | null;
}

export type MemberCreate = Pick<MemberRow, "external_user_id" | "username"> &
  Partial<Pick<MemberRow, "display_name" | "avatar_url" | "bio">>;
export type MemberPatch = Partial<Omit<MemberRow, "id" | "external_user_id">>;

export type PickWrite = Omit<PickRow, "id" | "member" | "date_created" | "date_updated"> & { member: string };
export type PickPatch = Partial<Omit<PickWrite, "member">>;

export interface PickQuery {
  memberId?: string;
  kind?: PickKind;
  status?: PickStatus;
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
  listPicks(q: PickQuery): Promise<PickRow[]>;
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
  /** "collection.field" for each optional field the live schema lacks. */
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
  "is_admin",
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
  "status",
  "date_created",
  "date_updated",
  "member.id",
  "member.username",
  "member.display_name",
  "member.avatar_url",
] as const;

/** A fresh, mutable copy per call — the guard prunes in place. */
const memberFields = () => [...MEMBER_FIELDS] as string[];
const pickFields = () => [...PICK_FIELDS] as string[];

type Filter = Record<string, unknown>;
const and = (...parts: Array<Filter | null | undefined | false>): Filter | undefined => {
  const kept = parts.filter(Boolean) as Filter[];
  return kept.length ? { _and: kept } : undefined;
};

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

  async function findOneMember(filter: Filter): Promise<MemberRow | null> {
    const rows = await guard.run(M, memberFields(), (fields) =>
      req<MemberRow[]>(readItems(M as never, { fields, filter, limit: 1 } as never)),
    );
    return rows[0] ?? null;
  }

  function pickFilter(q: PickQuery): Filter | undefined {
    return and(
      q.memberId ? { member: { _eq: q.memberId } } : null,
      q.kind ? { kind: { _eq: q.kind } } : null,
      q.status ? { status: { _eq: q.status } } : null,
    );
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

    async listPicks(q) {
      return guard.run(P, pickFields(), (fields) =>
        req<PickRow[]>(
          readItems(P as never, {
            fields,
            filter: pickFilter(q),
            sort: ["-date_created"],
            limit: q.limit,
            offset: q.offset ?? 0,
          } as never),
        ),
      );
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
      return guard.create(P, pickFields(), { ...data }, (fields, payload) =>
        req<PickRow>(createItem(P as never, payload as never, { fields } as never)),
      );
    },

    async updatePick(id, patch) {
      const payload: Record<string, unknown> = { ...patch };
      return guard.run(
        P,
        pickFields(),
        (fields) => req<PickRow>(updateItem(P as never, id, payload as never, { fields } as never)),
        payload,
      );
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

    pendingMigration: () => guard.pendingMigration(),

    async ping() {
      await req(readItems(M as never, { fields: ["id"], limit: 1 } as never));
    },
  };
}
