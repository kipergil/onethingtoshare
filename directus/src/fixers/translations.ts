/**
 * Data fixer (run on demand, safe to re-run): every pick gets its title and note in Turkish and
 * English (by Claude Haiku, 25 picks per request), and its search text — what the feed's search
 * matches — is brought up to date. Only picks without both titles are translated; nothing a member
 * or editor wrote in those fields is replaced.
 *
 *   npm run directus:fix:translations -- [--dry-run] [--limit 50] [--report report.csv] [--search-only]
 *
 * --dry-run translates nothing and writes nothing: it counts. --search-only rewrites search text
 * only (no Claude). Needs ANTHROPIC_API_KEY unless --search-only or --dry-run.
 */
import fs from "node:fs";
import { readItems, updateItem } from "@directus/sdk";
import { searchTextOf } from "../../../shared/search-text.js";
import { createTranslator, TRANSLATE_BATCH, translationFields, type Translation } from "../../../server/lib/translate.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

type Row = {
  id: string;
  kind: string;
  title: string;
  creator: string | null;
  note: string | null;
  categories: string[] | string | null;
  title_tr: string | null;
  note_tr: string | null;
  title_en: string | null;
  note_en: string | null;
  search_text: string | null;
};

const PAGE = 500;
const PARALLEL = 4;
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const SEARCH_ONLY = process.argv.includes("--search-only");
const LIMIT = Number(arg("--limit") ?? Infinity);
const REPORT = arg("--report");

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/\n/g, " ")}"`;

/** Run `fn` over `items`, `n` at a time. */
async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

async function main() {
  const client = adminClient();
  const rows: Row[] = [];
  for (let page = 1; ; page++) {
    const got = await call<Row[]>(
      client,
      readItems("otts_picks" as never, {
        fields: ["id", "kind", "title", "creator", "note", "categories", "title_tr", "note_tr", "title_en", "note_en", "search_text"],
        sort: ["id"],
        limit: PAGE,
        page,
      } as never),
    );
    rows.push(...got);
    if (got.length < PAGE) break;
  }
  const untranslated = SEARCH_ONLY ? [] : rows.filter((r) => !r.title_tr || !r.title_en).slice(0, LIMIT);
  console.log(`${rows.length} pick(s) read; ${untranslated.length} to translate${SEARCH_ONLY ? " (search text only)" : ""}.`);
  if (DRY_RUN) {
    const stale = rows.filter((r) => r.search_text !== searchTextOf(r)).length;
    console.log(`${stale} search text(s) out of date. Dry run — nothing translated or written.`);
    return;
  }

  // Save one pick: a busy Directus ("Under pressure") is given a moment and asked again.
  let written = 0;
  const save = async (id: string, patch: Record<string, unknown>) => {
    for (let attempt = 1; ; attempt++) {
      try {
        await call(client, updateItem("otts_picks" as never, id, patch as never, { fields: ["id"] } as never));
        written++;
        return;
      } catch (err) {
        if (attempt >= 5 || !/pressure|unavailable|429|503/i.test(describeError(err))) throw err;
        await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
    }
  };
  const patchFor = (r: Row, t?: Translation) => {
    const patch: Record<string, unknown> = t ? translationFields(t) : {};
    const search = searchTextOf({ ...r, ...patch });
    if (search !== r.search_text) patch.search_text = search;
    return patch;
  };

  // Translate in batches, saving each batch as it comes, so an interrupted run keeps its progress.
  // A batch that fails is reported and left for the next run.
  const done = new Map<string, Translation>();
  let failed = 0;
  if (untranslated.length) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is required to translate (or pass --search-only)");
    const translate = createTranslator(apiKey);
    const batches: Row[][] = [];
    for (let i = 0; i < untranslated.length; i += TRANSLATE_BATCH) batches.push(untranslated.slice(i, i + TRANSLATE_BATCH));
    let n = 0;
    await pool(batches, PARALLEL, async (batch) => {
      let got: Translation[] = [];
      try {
        got = await translate(batch);
      } catch (err) {
        failed += batch.length;
        console.warn(`A batch of ${batch.length} failed: ${describeError(err)}`);
      }
      const byId = new Map(batch.map((r) => [r.id, r]));
      for (const t of got) {
        done.set(t.id, t);
        await save(t.id, patchFor(byId.get(t.id)!, t));
      }
      if (++n % 10 === 0 || n === batches.length) console.log(`  translated and saved ${done.size} (${n}/${batches.length} batches)`);
    });
  }

  // Then the search text of every other pick that's out of date.
  for (const r of rows) {
    if (done.has(r.id)) continue;
    const patch = patchFor(r);
    if (Object.keys(patch).length) await save(r.id, patch);
  }
  if (REPORT) {
    const lines = ["id,kind,title,title_tr,title_en,note,note_tr,note_en"];
    for (const r of rows) {
      const t = done.get(r.id);
      if (t) lines.push([r.id, r.kind, r.title, t.title_tr, t.title_en, r.note, t.note_tr, t.note_en].map(csv).join(","));
    }
    fs.writeFileSync(REPORT, lines.join("\n") + "\n");
  }
  console.log(`Translated ${done.size}${failed ? `, ${failed} failed (run again to retry)` : ""}; ${written} pick(s) written.`);
}

main().catch((err) => {
  console.error("translations fixer failed:", describeError(err));
  process.exit(1);
});
