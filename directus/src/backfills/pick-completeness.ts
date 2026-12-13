/**
 * Backfill (run explicitly, after schema:apply adds otts_picks.completeness):
 * sets each pick's feed-order score — 1 for a picture + 1 for a link (shared/completeness.ts).
 *
 *   npm run directus:backfill:pick-completeness [-- --dry-run]
 *
 * Idempotent: only picks whose stored score differs are written, and only that one field.
 */
import { readItems, updateItems } from "@directus/sdk";
import { completenessOf } from "../../../shared/completeness.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

type Row = { id: string; link_url: string | null; image_url: string | null; images: unknown; completeness: number | null };
const PAGE = 500;

async function main() {
  const client = adminClient();
  const byScore = new Map<number, string[]>();
  let seen = 0;
  for (let page = 1; ; page++) {
    const rows = await call<Row[]>(
      client,
      readItems("otts_picks" as never, { fields: ["id", "link_url", "image_url", "images", "completeness"], sort: ["id"], limit: PAGE, page } as never),
    );
    for (const r of rows) {
      const score = completenessOf({ link_url: r.link_url, image_url: r.image_url, images: Array.isArray(r.images) ? r.images : null });
      if (r.completeness !== score) byScore.set(score, [...(byScore.get(score) ?? []), r.id]);
    }
    seen += rows.length;
    if (rows.length < PAGE) break;
  }
  const changes = [...byScore].map(([score, ids]) => `${ids.length} → ${score}`).join(", ");
  console.log(`${seen} pick(s) read; to update: ${changes || "none"}.`);
  if (DRY_RUN) return console.log("Dry run — nothing written.");
  for (const [score, ids] of byScore) {
    for (let i = 0; i < ids.length; i += 200) {
      await call(client, updateItems("otts_picks" as never, ids.slice(i, i + 200), { completeness: score } as never, { fields: ["id"] } as never));
    }
  }
  console.log("Done.");
}

main().catch((err) => {
  console.error("backfill failed:", describeError(err));
  process.exit(1);
});
