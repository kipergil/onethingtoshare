/**
 * One export, start to finish: read it, keep only messages newer than the last run, find the
 * recommended items, drop what the app already has, fill in links and covers, post the rest
 * under the import account, and save the new cursor.
 *
 * Returns counts only, and how many creates Directus refused: the caller keeps the file and the
 * old cursor then, so the next run tries again (the duplicate check skips what did go in).
 * Nothing personal is kept: senders exist only as per-run codes in memory, and the run record
 * holds counts plus message-time hashes.
 */
import { keepCategories } from "../shared/categories.js";
import { pickCreateSchema } from "../shared/schemas.js";
import { anonymise, chatTextFrom, cursorAfter, newSince, parseChat } from "./chat.js";
import { enrich, type EnrichDeps } from "./enrich.js";
import { extractItems, isWorthPosting, itemKey, type ChunkReader } from "./extract.js";
import type { ImportStore, RunRecord } from "./store.js";

export interface ImportConfig {
  source: string;
  /** The account the items are posted under, e.g. "import:uk-oburlar". */
  memberExternalId: string;
  /** Without a saved cursor every message would be read again (the whole group's history): refuse unless asked. */
  allowFirstRun?: boolean;
}

export const CONTEXT = 20;
const CONCURRENCY = 4;

export async function importExport(bytes: Uint8Array, config: ImportConfig, deps: { store: ImportStore; read: ChunkReader; enrich: EnrichDeps }): Promise<{ run: RunRecord; writeErrors: number }> {
  const all = anonymise(parseChat(chatTextFrom(bytes)));
  const cursor = await deps.store.cursor(config.source);
  if (!cursor && !config.allowFirstRun) throw new Error(`No saved cursor for ${config.source}: seed one first (see the README)`);
  const fresh = newSince(all, cursor);
  const run: RunRecord = { source: config.source, last_message_at: cursor?.last_message_at ?? "", last_fingerprints: cursor?.last_fingerprints ?? [], messages: fresh.length, found: 0, existing: 0, published: 0, weak: 0, failed: 0 };
  if (!fresh.length) return { run, writeErrors: 0 };

  const firstIndex = all.indexOf(fresh[0]);
  const context = all.slice(Math.max(0, firstIndex - CONTEXT), firstIndex);
  const found = await extractItems(fresh, context, deps.read);
  run.found = found.length;

  const { keys, links } = await deps.store.existing();
  const worth = found.filter(isWorthPosting);
  run.weak = found.length - worth.length;
  const todo = worth.filter((f) => !keys.has(itemKey(f)) && !(f.link && links.has(f.link)));
  run.existing = worth.length - todo.length;

  const memberId = todo.length ? await deps.store.memberId(config.memberExternalId) : "";
  let next = 0;
  let writeErrors = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < todo.length) {
        const item = await enrich(todo[next++], deps.enrich);
        const parsed = pickCreateSchema.safeParse({
          kind: item.kind,
          title: item.title,
          creator: item.creator,
          note: item.note || null,
          link_url: item.link,
          image_url: item.image_url,
          categories: keepCategories(item.kind, item.categories),
          status: "published",
        });
        if (!parsed.success) {
          run.failed++;
          continue;
        }
        try {
          await deps.store.createPick(memberId, parsed.data);
          run.published++;
        } catch {
          run.failed++;
          writeErrors++;
        }
      }
    }),
  );

  const after = cursorAfter(fresh, cursor)!;
  run.last_message_at = after.last_message_at;
  run.last_fingerprints = after.last_fingerprints;
  return { run, writeErrors };
}
