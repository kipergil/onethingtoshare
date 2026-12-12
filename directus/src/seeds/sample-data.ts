/**
 * Seed (run explicitly, never part of apply): one clearly-labelled DUMMY member and
 * one DUMMY pick for every kind, so an empty feed has something to show.
 *
 *   npm --prefix directus run seed:sample-data [-- --dry-run]
 *   npm --prefix directus run seed:sample-data -- --remove     # deletes the dummy member and its picks
 *
 * Idempotent: the member is found by its fixed external_user_id and each pick by
 * (member, kind, title), so a second run creates nothing; a sample whose text changed
 * here is updated in place. Works with the admin token
 * or with the app's service token (it only touches otts_members / otts_picks).
 */
import { createItem, deleteItem, readItems, updateItem } from "@directus/sdk";
import { PICK_KINDS, type PickKind } from "../../../shared/enums.js";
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
const SAMPLE_PICKS: Record<PickKind, { title: string; creator: string; note: string }> = {
  movie: { title: "[Dummy] The Long Afternoon", creator: "Sample Director", note: "A placeholder film to show how a movie pick looks." },
  series: { title: "[Dummy] Harbour Lights, Season 1", creator: "Sample Studio", note: "A placeholder series to show how a series pick looks." },
  book: { title: "[Dummy] Notes from a Quiet Island", creator: "Sample Author", note: "A placeholder book to show how a book pick looks." },
  music: { title: "[Dummy] Paper Lanterns (Album)", creator: "Sample Band", note: "A placeholder album to show how a music pick looks." },
  podcast: { title: "[Dummy] Ten Minutes of Curiosity", creator: "Sample Host", note: "A placeholder podcast to show how a podcast pick looks." },
  place: { title: "[Dummy] The Corner Café", creator: "Sample Town", note: "A placeholder place to show how a place pick looks." },
  service: { title: "[Dummy] Fix-It Bike Repair", creator: "Sample Repairs Ltd", note: "A placeholder service to show how a service pick looks." },
  activity: { title: "[Dummy] Sunrise Coastal Walk", creator: "Sample Walking Club", note: "A placeholder activity to show how an activity pick looks." },
  supermarket_product: { title: "[Dummy] Toasted Oat Granola", creator: "Sample Brand", note: "A placeholder supermarket product to show how a product pick looks." },
  other: { title: "[Dummy] A Well-Made Notebook", creator: "Sample Maker", note: "A placeholder for anything else worth sharing." },
};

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

  const have = await call<Array<{ id: string; kind: string; title: string; creator: string | null; note: string | null }>>(
    client,
    readItems("otts_picks" as never, { fields: ["id", "kind", "title", "creator", "note"], filter: { member: { _eq: memberId } }, limit: -1 } as never),
  );
  for (const kind of PICK_KINDS) {
    const sample = SAMPLE_PICKS[kind];
    const note = `${NOTE_PREFIX} ${sample.note}`;
    const existing = have.find((p) => p.kind === kind && p.title === sample.title);
    if (existing) {
      if (existing.creator !== sample.creator || existing.note !== note) {
        console.log(`UPDATE ${kind}: ${sample.title}`);
        created++;
        if (!DRY_RUN) await call(client, updateItem("otts_picks" as never, existing.id, { creator: sample.creator, note } as never));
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
