/**
 * Backfill (run explicitly, after schema:apply adds otts_picks.like_count):
 * stores each pick's like count — how many members like it — so the feed can sort by it.
 *
 *   npm run directus:backfill:like-counts [-- --dry-run]
 *
 * Idempotent: only picks whose stored count differs are written, and only that one field.
 * The app keeps the count up to date on every like and unlike; this repairs any drift.
 */
import { readItems, updateItems } from "@directus/sdk";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

const PAGE = 500;

async function main() {
  const client = adminClient();
  // Members per pick: a member is counted once, even if a duplicate like slipped in.
  const likers = new Map<string, Set<string>>();
  for (let page = 1; ; page++) {
    const rows = await call<Array<{ pick: string; member: string }>>(
      client,
      readItems("otts_likes" as never, { fields: ["pick", "member"], sort: ["id"], limit: PAGE, page } as never),
    );
    for (const r of rows) likers.set(r.pick, (likers.get(r.pick) ?? new Set()).add(r.member));
    if (rows.length < PAGE) break;
  }
  const byCount = new Map<number, string[]>();
  let seen = 0;
  for (let page = 1; ; page++) {
    const rows = await call<Array<{ id: string; like_count: number | null }>>(
      client,
      readItems("otts_picks" as never, { fields: ["id", "like_count"], sort: ["id"], limit: PAGE, page } as never),
    );
    for (const r of rows) {
      const count = likers.get(r.id)?.size ?? 0;
      if (r.like_count !== count) byCount.set(count, [...(byCount.get(count) ?? []), r.id]);
    }
    seen += rows.length;
    if (rows.length < PAGE) break;
  }
  const changes = [...byCount].map(([n, ids]) => `${ids.length} → ${n}`).join(", ");
  console.log(`${seen} pick(s) read; to update: ${changes || "none"}.`);
  if (DRY_RUN) return console.log("Dry run — nothing written.");
  for (const [count, ids] of byCount) {
    for (let i = 0; i < ids.length; i += 200) {
      await call(client, updateItems("otts_picks" as never, ids.slice(i, i + 200), { like_count: count } as never, { fields: ["id"] } as never));
    }
  }
  console.log("Done.");
}

main().catch((err) => {
  console.error("backfill failed:", describeError(err));
  process.exit(1);
});
