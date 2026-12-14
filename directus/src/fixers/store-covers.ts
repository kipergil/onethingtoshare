/**
 * Data fixer (run on demand, safe to re-run): supermarket products with no picture get their
 * supermarket's logo as the cover, and an empty brand is filled with the supermarket's name when
 * the title shows it's the store's own label. Only fills gaps; never replaces anything a member set.
 *
 *   npm run directus:fix:store-covers -- [--dry-run] [--report report.csv] [--origin https://…]
 *
 * Which supermarket, and how sure: shared/stores.ts (detectStore). The logos are served by the app
 * from client/public/store-logos/, so --origin (default APP_URL, else the production site) must be
 * the site's address. Keeps the feed-order score (completeness) in step; a logo doesn't count as a picture.
 */
import fs from "node:fs";
import { readItems, updateItem } from "@directus/sdk";
import { completenessOf } from "../../../shared/completeness.js";
import { storeFix } from "../../../shared/stores.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

type Row = {
  id: string;
  title: string;
  creator: string | null;
  note: string | null;
  link_url: string | null;
  image_url: string | null;
  images: string[] | null;
};

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function main() {
  const origin = (arg("--origin") ?? process.env.APP_URL ?? "https://onethingtoshare.vercel.app").replace(/\/+$/, "");
  if (!/^https:\/\//.test(origin)) throw new Error(`--origin must be the site's https address, got ${origin}`);
  const client = adminClient();

  const rows: Row[] = [];
  for (let page = 1; ; page++) {
    const batch = await call<Row[]>(
      client,
      readItems("otts_picks" as never, {
        fields: ["id", "title", "creator", "note", "link_url", "image_url", "images"],
        filter: { kind: { _eq: "supermarket_product" } },
        sort: ["id"],
        limit: 500,
        page,
      } as never),
    );
    rows.push(...batch);
    if (batch.length < 500) break;
  }

  const todo = rows.flatMap((row) => {
    const images = Array.isArray(row.images) ? row.images : null;
    const fix = storeFix({ ...row, images }, origin);
    if (!fix) return [];
    const patch: Record<string, string | number> = { ...fix.patch };
    if (fix.patch.image_url) patch.completeness = completenessOf({ ...row, images, image_url: fix.patch.image_url });
    return [{ row, fix, patch }];
  });

  const byStore = new Map<string, { covers: number; brands: number }>();
  const bySource = new Map<string, number>();
  for (const { fix } of todo) {
    const s = byStore.get(fix.store.name) ?? { covers: 0, brands: 0 };
    if (fix.patch.image_url) s.covers++;
    if (fix.patch.creator) s.brands++;
    byStore.set(fix.store.name, s);
    bySource.set(fix.source, (bySource.get(fix.source) ?? 0) + 1);
  }
  console.log(`${rows.length} supermarket product(s); ${todo.length} to fix: ${todo.filter((t) => t.fix.patch.image_url).length} logo cover(s), ${todo.filter((t) => t.fix.patch.creator).length} brand(s).`);
  for (const [name, s] of [...byStore].sort((a, b) => b[1].covers - a[1].covers)) console.log(`  ${name}: ${s.covers} cover(s), ${s.brands} brand(s)`);
  console.log(`  Decided by: ${[...bySource].map(([k, n]) => `${k} ${n}`).join(", ")}`);

  const report = arg("--report");
  if (report) {
    const lines = ["id,title,brand,store,decided_by,sets_cover,sets_brand,link"];
    for (const { row, fix } of todo) {
      lines.push([row.id, row.title, row.creator, fix.store.name, fix.source, fix.patch.image_url ? "yes" : "", fix.patch.creator ?? "", row.link_url].map(csv).join(","));
    }
    fs.writeFileSync(report, lines.join("\n") + "\n");
    console.log(`Report: ${report}`);
  }
  if (DRY_RUN) return console.log("Dry run — nothing written.");

  let next = 0, done = 0;
  const failed: string[] = [];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < todo.length) {
        const { row, patch } = todo[next++];
        try {
          await call(client, updateItem("otts_picks" as never, row.id, patch as never, { fields: ["id"] } as never));
          done++;
        } catch (err) {
          failed.push(`${row.id}: ${describeError(err)}`);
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
  console.error(describeError(err));
  process.exit(1);
});
