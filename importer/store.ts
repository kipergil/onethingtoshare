/**
 * The importer's reads and writes in Directus, with the app's service token. Only touches
 * otts_members (to find the import account), otts_picks and otts_import_runs.
 *
 * A create is never retried: Directus can insert a row and then fail the response, so a retry
 * could duplicate it. The next run's duplicate check picks the item up instead.
 */
import { createDirectus, createItem, readItems, rest, staticToken } from "@directus/sdk";
import { completenessOf } from "../shared/completeness.js";
import type { PickCreateInput } from "../shared/schemas.js";
import type { Cursor } from "./chat.js";
import { itemKey } from "./extract.js";

export interface RunRecord {
  source: string;
  last_message_at: string;
  last_fingerprints: string[];
  messages: number;
  found: number;
  existing: number;
  published: number;
  weak: number;
  failed: number;
}

export interface ImportStore {
  /** The cursor saved by the last run for this source, or null on the first run. */
  cursor(source: string): Promise<Cursor | null>;
  /** Every pick already in the app (any member), as item keys and links, for the duplicate check. */
  existing(): Promise<{ keys: Set<string>; links: Set<string> }>;
  /** The import account's member id. */
  memberId(externalUserId: string): Promise<string>;
  createPick(memberId: string, input: PickCreateInput): Promise<void>;
  recordRun(run: RunRecord): Promise<void>;
}

/** Links that say nothing about which item they are (searches), so never count as the same item. */
export const isSearchLink = (url: string) => /google\.[a-z.]+\/(maps\/)?search/i.test(url);

export function createDirectusStore(url: string, token: string): ImportStore {
  const client = createDirectus(url.replace(/\/+$/, "")).with(staticToken(token)).with(rest());
  const read = <T>(collection: string, query: Record<string, unknown>) => client.request(readItems(collection as never, query as never)) as Promise<T>;
  return {
    async cursor(source) {
      const rows = await read<Array<{ last_message_at: string; last_fingerprints: string[] | null }>>("otts_import_runs", {
        fields: ["last_message_at", "last_fingerprints"],
        filter: { source: { _eq: source } },
        sort: ["-last_message_at"],
        limit: 1,
      });
      return rows[0] ? { last_message_at: rows[0].last_message_at, last_fingerprints: rows[0].last_fingerprints ?? [] } : null;
    },
    async existing() {
      const rows = await read<Array<{ kind: string; title: string; link_url: string | null }>>("otts_picks", { fields: ["kind", "title", "link_url"], limit: -1 });
      const keys = new Set(rows.map(itemKey));
      const links = new Set(rows.map((r) => r.link_url).filter((l): l is string => !!l && !isSearchLink(l)));
      return { keys, links };
    },
    async memberId(externalUserId) {
      const rows = await read<Array<{ id: string }>>("otts_members", { fields: ["id"], filter: { external_user_id: { _eq: externalUserId } }, limit: 1 });
      if (!rows[0]) throw new Error(`No member with external_user_id ${externalUserId}`);
      return rows[0].id;
    },
    async createPick(memberId, input) {
      await client.request(createItem("otts_picks" as never, { ...input, member: memberId, completeness: completenessOf(input) } as never, { fields: ["id"] } as never));
    },
    async recordRun(run) {
      await client.request(createItem("otts_import_runs" as never, run as never, { fields: ["id"] } as never));
    },
  };
}
