/**
 * THE ONLY module that talks to Directus. Typed per collection.
 * Every call goes through SchemaGuard so a deploy that outruns a schema
 * migration degrades instead of failing.
 */
import { createItem, deleteItem, readItem, readItems, updateItem } from "@directus/sdk";
import type { PickKind, PickStatus, Tier } from "../shared/enums.js";
import { createDirectusClient, createFieldProbe, isDirectusResponseError, type DirectusClient } from "./lib/directus.js";
import { SchemaGuard } from "./lib/schema-guard.js";

export const COLLECTIONS = { members: "otts_members", picks: "otts_picks" } as const;

export interface MemberRow {
  id: string;
  external_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
  tier: Tier;
  stripe_customer_id: string | null;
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
  season: number;
  link_url: string | null;
  image_url?: string | null;
  place?: string | null;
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
  season?: number;
  limit: number;
  offset?: number;
}

export interface PickCountQuery {
  memberId: string;
  kind?: PickKind;
  season?: number;
  createdSince?: string;
  excludeId?: string;
}

export interface Storage {
  findMemberByExternalId(externalId: string): Promise<MemberRow | null>;
  findMemberById(id: string): Promise<MemberRow | null>;
  findMemberByUsername(username: string): Promise<MemberRow | null>;
  findMemberByStripeCustomer(customerId: string): Promise<MemberRow | null>;
  createMember(data: MemberCreate): Promise<MemberRow>;
  updateMember(id: string, patch: MemberPatch): Promise<MemberRow>;
  deleteMember(id: string): Promise<void>;
  listPicks(q: PickQuery): Promise<PickRow[]>;
  getPick(id: string): Promise<PickRow | null>;
  countPicks(q: PickCountQuery): Promise<number>;
  createPick(data: PickWrite): Promise<PickRow>;
  updatePick(id: string, patch: PickPatch): Promise<PickRow>;
  deletePick(id: string): Promise<void>;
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
  "tier",
  "stripe_customer_id",
  "is_admin",
] as const;

const PICK_FIELDS = [
  "id",
  "kind",
  "title",
  "creator",
  "note",
  "season",
  "link_url",
  "image_url",
  "place",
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

  function pickFilter(q: Omit<PickCountQuery, "memberId"> & { memberId?: string; status?: PickStatus }): Filter | undefined {
    return and(
      q.memberId ? { member: { _eq: q.memberId } } : null,
      q.kind ? { kind: { _eq: q.kind } } : null,
      q.season ? { season: { _eq: q.season } } : null,
      q.status ? { status: { _eq: q.status } } : null,
      q.createdSince ? { date_created: { _gte: q.createdSince } } : null,
      q.excludeId ? { id: { _neq: q.excludeId } } : null,
    );
  }

  return {
    findMemberByExternalId: (externalId) => findOneMember({ external_user_id: { _eq: externalId } }),
    findMemberByUsername: (username) => findOneMember({ username: { _eq: username } }),
    findMemberByStripeCustomer: (customerId) => findOneMember({ stripe_customer_id: { _eq: customerId } }),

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

    async countPicks(q) {
      const rows = await req<Array<{ id: string }>>(
        readItems(P as never, { fields: ["id"], filter: pickFilter(q), limit: -1 } as never),
      );
      return rows.length;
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

    pendingMigration: () => guard.pendingMigration(),

    async ping() {
      await req(readItems(M as never, { fields: ["id"], limit: 1 } as never));
    },
  };
}
