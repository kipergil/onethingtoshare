/**
 * Backfill (run explicitly, never part of apply): give every pick without a season
 * the year it was created. Idempotent — it only touches rows where season is null.
 *   npm --prefix directus run backfill:pick-season [-- --dry-run]
 */
import { readItems, updateItem } from "@directus/sdk";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

async function main() {
  const client = adminClient();
  let updated = 0;
  for (;;) {
    const rows = await call<Array<{ id: string; date_created: string | null }>>(
      client,
      readItems("otts_picks" as never, { fields: ["id", "date_created"], filter: { season: { _null: true } }, limit: 100 } as never),
    );
    if (rows.length === 0) break;
    for (const row of rows) {
      const season = new Date(row.date_created ?? Date.now()).getUTCFullYear();
      if (!DRY_RUN) await call(client, updateItem("otts_picks" as never, row.id, { season } as never));
      updated++;
    }
    if (DRY_RUN) break;
  }
  console.log(`${DRY_RUN ? "Would backfill" : "Backfilled"} ${updated} pick(s).`);
}

main().catch((err) => {
  console.error("backfill failed:", describeError(err));
  process.exit(1);
});
