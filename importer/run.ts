/**
 * The weekly WhatsApp import (npm run importer:whatsapp, from the GitHub Action).
 *
 * Looks in the Drive folder; with no export there it stops ("skip"). Otherwise, oldest first,
 * each export is imported and then deleted. Logs and the job summary hold counts only: no message
 * text, names, numbers or titles.
 */
import fs from "node:fs";
import { createCoverFinder } from "../server/lib/covers.js";
import { fetchLinkPreview } from "../server/lib/link-preview.js";
import { createDriveBridge } from "./drive.js";
import { createPageFinder } from "./enrich.js";
import { createChunkReader } from "./extract.js";
import { importExport } from "./pipeline.js";
import { createDirectusStore } from "./store.js";

const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}`);
  return v;
};

const summary = (line: string) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
};

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const folder = createDriveBridge(need("DRIVE_BRIDGE_URL"), need("DRIVE_BRIDGE_TOKEN"));
  const files = (await folder.list()).filter((f) => /\.(zip|txt)$/i.test(f.name));
  if (!files.length) return summary("No export in the folder: nothing to do.");

  const apiKey = need("ANTHROPIC_API_KEY");
  const store = createDirectusStore(need("DIRECTUS_URL"), need("DIRECTUS_SERVICE_TOKEN"));
  const deps = {
    store: dryRun ? { ...store, createPick: async () => {}, recordRun: async () => {} } : store,
    read: createChunkReader(apiKey),
    enrich: {
      // Small shops answer "too many requests" to quick repeat visits: wait and try once more.
      preview: (url: string) => fetchLinkPreview(url).catch(() => new Promise((r) => setTimeout(r, 4000)).then(() => fetchLinkPreview(url))),
      findPage: createPageFinder(apiKey),
      findCover: createCoverFinder(undefined, () => {}),
    },
  };
  const config = { source: process.env.IMPORT_SOURCE ?? "uk-oburlar", memberExternalId: process.env.IMPORT_MEMBER ?? "import:uk-oburlar" };

  summary(`${files.length} export(s) to process${dryRun ? " (dry run: nothing written or deleted)" : ""}.`);
  let failed = false;
  for (const [n, file] of files.entries()) {
    const label = `Export ${n + 1}`;
    try {
      const { run, writeErrors } = await importExport(await folder.download(file.id), config, deps);
      summary(`${label}: ${run.messages} new message(s), ${run.found} item(s) found, ${run.published} posted, ${run.existing} already in the app, ${run.weak} passing mention(s) skipped, ${run.failed} failed.`);
      if (writeErrors) {
        failed = true;
        summary(`${label}: kept for the next run, because Directus refused ${writeErrors} item(s).`);
        continue;
      }
      if (dryRun) continue;
      if (run.messages) await store.recordRun(run);
      await folder.remove(file.id);
      summary(`${label}: deleted from the folder.`);
    } catch (err) {
      failed = true;
      // The error's message only: a stack or response body could carry message text.
      summary(`${label}: failed (${err instanceof Error ? err.message.slice(0, 200) : "unknown error"}); kept for the next run.`);
    }
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(`Import failed: ${err instanceof Error ? err.message.slice(0, 200) : "unknown error"}`);
  process.exit(1);
});
