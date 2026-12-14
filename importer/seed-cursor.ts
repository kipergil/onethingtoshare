/**
 * Saves a starting cursor from an export that has already been imported by hand, so the weekly
 * run reads only messages newer than it (and never the whole history again).
 *
 *   npm run importer:seed-cursor -- --file export.zip [--source uk-oburlar] [--dry-run]
 *
 * Writes one otts_import_runs row: the newest message's time and hashes, and zero counts.
 */
import fs from "node:fs";
import { anonymise, chatTextFrom, cursorAfter, parseChat } from "./chat.js";
import { createDirectusStore } from "./store.js";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const file = arg("--file");
  if (!file) throw new Error("Pass --file <export.zip>");
  const source = arg("--source") ?? "uk-oburlar";
  const messages = anonymise(parseChat(chatTextFrom(new Uint8Array(fs.readFileSync(file)))));
  const cursor = cursorAfter(messages, null);
  if (!cursor) throw new Error("No messages in the export");
  console.log(`${messages.length} messages; newest at ${cursor.last_message_at}.`);
  if (process.argv.includes("--dry-run")) return console.log("Dry run — nothing written.");
  const { DIRECTUS_URL, DIRECTUS_SERVICE_TOKEN } = process.env;
  if (!DIRECTUS_URL || !DIRECTUS_SERVICE_TOKEN) throw new Error("Set DIRECTUS_URL and DIRECTUS_SERVICE_TOKEN");
  const store = createDirectusStore(DIRECTUS_URL, DIRECTUS_SERVICE_TOKEN);
  const existing = await store.cursor(source);
  if (existing && existing.last_message_at >= cursor.last_message_at) return console.log(`A cursor at ${existing.last_message_at} is already saved: nothing to do.`);
  await store.recordRun({ source, ...cursor, messages: 0, found: 0, existing: 0, published: 0, weak: 0, failed: 0 });
  console.log("Cursor saved.");
}

main().catch((err) => {
  console.error(`seed-cursor failed: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
