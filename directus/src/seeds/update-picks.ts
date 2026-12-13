/**
 * Bulk update (run explicitly): sets link_url / image_url on existing picks from a JSON file.
 *
 *   npm --prefix directus run update:picks -- --file changes.json [--dry-run]
 *
 * File: [{ "id": "<pick uuid>", "link_url": "https://…", "image_url": "https://…" }, …]
 * - Only link_url and image_url can be set, each checked with the API's own rules (pickUpdateSchema);
 *   a field left out of an entry is left untouched (never sent as null).
 * - Keeps the feed-order score (completeness) in step with what it sets.
 * - Only fills gaps: a pick that already has a link keeps it, and image_url is only set on a pick with no
 *   cover at all, so nothing a member chose is overwritten. Re-running it changes nothing.
 */
import fs from "node:fs";
import { readItems, updateItem } from "@directus/sdk";
import { completenessOf } from "../../../shared/completeness.js";
import { pickUpdateSchema } from "../../../shared/schemas.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

type Change = { id: string; link_url?: string; image_url?: string };
type Row = { id: string; link_url: string | null; image_url: string | null; images: unknown };

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const file = arg("--file");
  if (!file) throw new Error("Pass --file <changes.json>");
  const changes = JSON.parse(fs.readFileSync(file, "utf8")) as Change[];
  const invalid = changes.filter((c) => !pickUpdateSchema.safeParse({ link_url: c.link_url, image_url: c.image_url }).success);
  if (invalid.length) {
    console.error(`${invalid.length} invalid change(s), nothing written:`, invalid.slice(0, 5));
    process.exit(1);
  }

  const client = adminClient();
  const current = new Map<string, Row>();
  for (let i = 0; i < changes.length; i += 100) {
    const ids = changes.slice(i, i + 100).map((c) => c.id);
    const rows = await call<Row[]>(client, readItems("otts_picks" as never, { fields: ["id", "link_url", "image_url", "images"], filter: { id: { _in: ids } }, limit: -1 } as never));
    for (const r of rows) current.set(r.id, r);
  }

  const todo: Array<{ id: string; patch: Record<string, string | number> }> = [];
  for (const c of changes) {
    const row = current.get(c.id);
    if (!row) continue;
    const patch: Record<string, string | number> = {};
    if (c.link_url && !row.link_url) patch.link_url = c.link_url;
    const hasCover = Boolean(row.image_url) || (Array.isArray(row.images) && row.images.length > 0);
    if (c.image_url && !hasCover) patch.image_url = c.image_url;
    if (Object.keys(patch).length) {
      patch.completeness = completenessOf({ ...row, images: Array.isArray(row.images) ? row.images : null, ...patch } as never);
      todo.push({ id: c.id, patch });
    }
  }
  console.log(`${changes.length} change(s): ${todo.length} to apply (${todo.filter((t) => t.patch.image_url).length} with a cover), ${changes.length - todo.length} already filled or missing.`);
  if (DRY_RUN) return console.log("Dry run — nothing written.");

  let next = 0, done = 0;
  const failed: string[] = [];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < todo.length) {
        const { id, patch } = todo[next++];
        try {
          await call(client, updateItem("otts_picks" as never, id, patch as never, { fields: ["id"] } as never));
          done++;
        } catch (err) {
          failed.push(`${id}: ${describeError(err)}`);
        }
      }
    }),
  );
  console.log(`Updated ${done} pick(s).`);
  if (failed.length) {
    console.error(`${failed.length} failed (re-run to retry):\n  ${failed.slice(0, 10).join("\n  ")}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("update failed:", describeError(err));
  process.exit(1);
});
