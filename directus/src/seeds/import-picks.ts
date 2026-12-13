/**
 * Bulk import (run explicitly, never part of apply): creates one member and its picks from a JSON file.
 *
 *   npm --prefix directus run import:picks -- --file path/to/import.json [--dry-run]
 *
 * File shape:
 *   { "member": { "external_user_id": "import:…", "username": "…", "display_name": "…", "bio": "…" },
 *     "items": [ { "ref": "…", "kind": "place", "title": "…", "creator": "…", "note": "…",
 *                  "link_url": "…", "image_url": "…", "categories": ["…"], "status": "published" } ] }
 *
 * - Every item is checked with the same Zod schema the API uses (pickCreateSchema), and its
 *   categories are filtered to the kind's own list, before anything is written.
 * - Idempotent: the member is found by external_user_id (an "import:" id, never a Clerk "user_" id, so no
 *   sign-in can claim it) and each pick by (member, kind, title), so a second run creates nothing.
 * - A create is never retried: Directus can insert a row and then fail the response, so a retry could
 *   duplicate it. A failed item is reported; re-running the script picks it up through the idempotency check.
 * - Only touches otts_members / otts_picks, so the app's service token is enough.
 */
import fs from "node:fs";
import { createItem, readItems } from "@directus/sdk";
import { keepCategories } from "../../../shared/categories.js";
import { completenessOf } from "../../../shared/completeness.js";
import { pickCreateSchema } from "../../../shared/schemas.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

interface ImportFile {
  member: { external_user_id: string; username: string; display_name: string; bio?: string };
  items: Array<Record<string, unknown> & { ref?: string }>;
}

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const key = (kind: string, title: string) => `${kind}\u0000${title.trim().toLowerCase()}`;
const CONCURRENCY = 4;

async function main() {
  const file = arg("--file");
  if (!file) throw new Error("Pass --file <import.json>");
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as ImportFile;
  if (!data.member?.external_user_id?.startsWith("import:")) throw new Error('member.external_user_id must start with "import:"');

  // Validate everything first: a bad file writes nothing.
  const picks: Array<{ ref: string; input: ReturnType<typeof pickCreateSchema.parse> }> = [];
  const invalid: string[] = [];
  for (const [n, raw] of data.items.entries()) {
    const { ref, ...rest } = raw;
    const parsed = pickCreateSchema.safeParse(rest);
    if (!parsed.success) {
      invalid.push(`${ref ?? n}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
      continue;
    }
    const input = { ...parsed.data, categories: keepCategories(parsed.data.kind, parsed.data.categories ?? []) };
    picks.push({ ref: String(ref ?? n), input });
  }
  if (invalid.length) {
    console.error(`${invalid.length} invalid item(s):\n  ${invalid.slice(0, 20).join("\n  ")}`);
    process.exit(1);
  }

  const client = adminClient();
  const found = await call<Array<{ id: string }>>(
    client,
    readItems("otts_members" as never, { fields: ["id"], filter: { external_user_id: { _eq: data.member.external_user_id } }, limit: 1 } as never),
  );
  let memberId = found[0]?.id;
  if (!memberId) {
    console.log(`CREATE member @${data.member.username}`);
    if (!DRY_RUN) {
      memberId = (await call<{ id: string }>(client, createItem("otts_members" as never, { ...data.member, is_admin: false } as never, { fields: ["id"] } as never))).id;
    }
  }

  const existing = new Set<string>();
  if (memberId) {
    const rows = await call<Array<{ kind: string; title: string }>>(
      client,
      readItems("otts_picks" as never, { fields: ["kind", "title"], filter: { member: { _eq: memberId } }, limit: -1 } as never),
    );
    for (const r of rows) existing.add(key(r.kind, r.title));
  }

  const seen = new Set<string>();
  const todo = picks.filter(({ input }) => {
    const k = key(input.kind, input.title);
    if (existing.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  console.log(`${picks.length} valid item(s): ${picks.length - todo.length} already present or duplicated, ${todo.length} to create.`);
  if (DRY_RUN || !memberId) return console.log(DRY_RUN ? "Dry run — nothing written." : "");

  let next = 0, created = 0;
  const failed: string[] = [];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < todo.length) {
        const { ref, input } = todo[next++];
        try {
          await call(client, createItem("otts_picks" as never, { ...input, member: memberId, completeness: completenessOf(input) } as never, { fields: ["id"] } as never));
          if (++created % 200 === 0) console.log(`${created} created`);
        } catch (err) {
          failed.push(`${ref}: ${describeError(err)}`);
        }
      }
    }),
  );
  console.log(`Created ${created} pick(s).`);
  if (failed.length) {
    console.error(`${failed.length} failed (re-run to retry them safely):\n  ${failed.slice(0, 20).join("\n  ")}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("import failed:", describeError(err));
  process.exit(1);
});
