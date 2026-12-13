/**
 * Seed (run explicitly, never part of apply): one clearly-labelled DUMMY member and
 * one DUMMY pick for every kind, so an empty feed has something to show.
 *
 *   npm --prefix directus run seed:sample-data [-- --dry-run]
 *   npm --prefix directus run seed:sample-data -- --remove     # deletes the dummy member and its picks
 *
 * Idempotent: the member is found by its fixed external_user_id and each pick by
 * (member, kind, title), so a second run creates nothing; a sample whose text or categories
 * changed here is updated in place, and a dummy pick whose kind has been retired is deleted
 * (only the dummy member's — nobody else's picks are touched). Works with the admin token
 * or with the app's service token (it only touches otts_members / otts_picks).
 */
import { createItem, deleteItem, readItems, updateItem } from "@directus/sdk";
import { keepCategories } from "../../../shared/categories.js";
import { PICK_KINDS, isPickKind, type PickKind } from "../../../shared/enums.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

const REMOVE = process.argv.includes("--remove");

const SAMPLE_MEMBER = {
  // Not a Clerk id (those start "user_"), so no real sign-in can ever claim this row.
  external_user_id: "sample:dummy-member",
  username: "sample-dummy",
  display_name: "Sample Member (dummy)",
  bio: "DUMMY ACCOUNT — sample data to show how the feed looks. Not a real person.",
  is_admin: false,
};

const NOTE_PREFIX = "DUMMY RECORD — sample entry, not a real recommendation.";

/** Typed by kind, so adding a kind to shared/enums.ts without a sample fails typecheck. */
const SAMPLE_PICKS: Record<PickKind, { title: string; creator: string; note: string; categories: string[] }> = {
  movie: { title: "[Dummy] The Long Afternoon", creator: "Sample Director", note: "A placeholder film to show how a movie pick looks.", categories: ["drama", "romance"] },
  series: { title: "[Dummy] Harbour Lights, Season 1", creator: "Sample Studio", note: "A placeholder series to show how a series pick looks.", categories: ["crime", "mystery"] },
  book: { title: "[Dummy] Notes from a Quiet Island", creator: "Sample Author", note: "A placeholder book to show how a book pick looks.", categories: ["literary", "travel"] },
  music: { title: "[Dummy] Paper Lanterns (Album)", creator: "Sample Band", note: "A placeholder album to show how a music pick looks.", categories: ["indie", "folk"] },
  podcast: { title: "[Dummy] Ten Minutes of Curiosity", creator: "Sample Host", note: "A placeholder podcast to show how a podcast pick looks.", categories: ["science", "education"] },
  place: { title: "[Dummy] The Corner Café", creator: "Sample Town", note: "A placeholder place to show how a place pick looks.", categories: ["cafe", "bakery"] },
  service: { title: "[Dummy] Fix-It Bike Repair", creator: "Sample Repairs Ltd", note: "A placeholder service to show how a service pick looks.", categories: ["home_repair"] },
  supermarket_product: { title: "[Dummy] Toasted Oat Granola", creator: "Sample Brand", note: "A placeholder supermarket product to show how a product pick looks.", categories: ["cereal", "snacks"] },
  clothing: { title: "[Dummy] Everyday Linen Shirt", creator: "Sample Label", note: "A placeholder clothing pick to show how a garment looks in the feed.", categories: ["shirts", "sustainable"] },
  recipe: { title: "[Dummy] Weeknight Lentil Soup", creator: "Sample Cook", note: "A placeholder recipe to show how a recipe pick looks.", categories: ["soup", "vegan", "quick"] },
  electronics: { title: "[Dummy] Pocket Noise-Cancelling Earbuds", creator: "Sample Electronics Co.", note: "A placeholder gadget to show how an electronics pick looks.", categories: ["audio"] },
};

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const asList = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : []);

async function main() {
  const client = adminClient();
  const existing = await call<Array<{ id: string }>>(
    client,
    readItems("otts_members" as never, {
      fields: ["id"],
      filter: { external_user_id: { _eq: SAMPLE_MEMBER.external_user_id } },
      limit: 1,
    } as never),
  );
  let memberId = existing[0]?.id;

  if (REMOVE) {
    if (!memberId) return console.log("No sample data to remove.");
    // otts_picks.member is ON DELETE CASCADE, so the dummy picks go with the member.
    if (!DRY_RUN) await call(client, deleteItem("otts_members" as never, memberId));
    return console.log(`${DRY_RUN ? "Would remove" : "Removed"} the dummy member and its picks.`);
  }

  let created = 0; // records created or updated
  if (!memberId) {
    console.log(`CREATE member @${SAMPLE_MEMBER.username}`);
    created++;
    if (DRY_RUN) return console.log(`Would also create ${PICK_KINDS.length} dummy picks.`);
    memberId = (await call<{ id: string }>(client, createItem("otts_members" as never, SAMPLE_MEMBER as never, { fields: ["id"] } as never))).id;
  }

  const have = await call<Array<{ id: string; kind: string; title: string; creator: string | null; note: string | null; categories: unknown }>>(
    client,
    readItems("otts_picks" as never, { fields: ["id", "kind", "title", "creator", "note", "categories"], filter: { member: { _eq: memberId } }, limit: -1 } as never),
  );
  // The dummy member's picks of a retired kind go; they can no longer be shown.
  for (const retired of have.filter((p) => !isPickKind(p.kind))) {
    console.log(`DELETE ${retired.kind}: ${retired.title}`);
    created++;
    if (!DRY_RUN) await call(client, deleteItem("otts_picks" as never, retired.id));
  }
  for (const kind of PICK_KINDS) {
    const sample = SAMPLE_PICKS[kind];
    const categories = keepCategories(kind, sample.categories);
    const note = `${NOTE_PREFIX} ${sample.note}`;
    const existing = have.find((p) => p.kind === kind && p.title === sample.title);
    if (existing) {
      if (existing.creator !== sample.creator || existing.note !== note || !sameList(asList(existing.categories), categories)) {
        console.log(`UPDATE ${kind}: ${sample.title}`);
        created++;
        if (!DRY_RUN) await call(client, updateItem("otts_picks" as never, existing.id, { creator: sample.creator, note, categories } as never));
      }
      continue;
    }
    console.log(`CREATE ${kind}: ${sample.title}`);
    created++;
    if (DRY_RUN) continue;
    await call(
      client,
      createItem("otts_picks" as never, {
        member: memberId,
        kind,
        title: sample.title,
        creator: sample.creator,
        note,
        categories,
        status: "published",
      } as never, { fields: ["id"] } as never),
    );
  }
  console.log(created === 0 ? "Sample data already present — no changes." : `${DRY_RUN ? "Would write" : "Wrote"} ${created} record(s).`);
}

main().catch((err) => {
  console.error("seed failed:", describeError(err));
  process.exit(1);
});
