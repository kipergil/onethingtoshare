import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot() {
  const ctx = await setup(currentSchema());
  cleanup.push(ctx.fake.close);
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  const add = (id: string, kind: string, extra: Record<string, unknown> = {}) => {
    const row = {
      id, member: ada.id, kind, title: `T-${id}`, creator: null, note: null, link_url: null, image_url: null,
      images: null, categories: null, my_one: null, former_my_one: null, status: "published",
      date_created: "2026-12-01T00:00:00Z", date_updated: null, ...extra,
    };
    (row as Record<string, unknown>).completeness = (row.image_url ? 1 : 0) + (row.link_url ? 1 : 0);
    ctx.fake.schema.otts_picks.rows.push(row);
  };
  const adjacent = async (id: string, category?: string) =>
    (await request(ctx.app).get(`/api/picks/${id}/adjacent${category ? `?category=${category}` : ""}`)).body;
  /** Follow Next from `start` to the end. */
  const walk = async (start: string, category?: string) => {
    const seen = [start];
    for (let r = await adjacent(start, category); r.next; r = await adjacent(r.next.id, category)) seen.push(r.next.id);
    return seen;
  };
  const feed = async (show: string) => ((await request(ctx.app).get(`/api/feed?show=${show}`)).body.picks as Array<{ id: string }>).map((p) => p.id);
  return { ...ctx, add, adjacent, walk, feed };
}

describe("GET /api/picks/:id/adjacent", () => {
  it("steps through the same type and tag in exactly the feed's order, ties included", async () => {
    const { add, walk, feed, adjacent } = await boot();
    const pic = { image_url: "https://i.example/a.jpg" }, link = { link_url: "https://e.example" };
    add("a", "place", { categories: "bakery", date_created: "2026-12-05T00:00:00Z" });
    add("b", "place", { categories: "bakery,cafe", date_created: "2026-12-03T00:00:00Z", ...pic, ...link });
    add("c", "place", { categories: "bakery", date_created: "2026-12-04T00:00:00Z", ...pic });
    add("d", "place", { categories: "bakery", date_created: "2026-12-04T00:00:00Z", ...link }); // same time and score as c
    add("e", "place", { categories: "cafe,bakery", date_created: "2026-12-02T00:00:00Z", ...pic });
    add("x", "place", { categories: "restaurant", date_created: "2026-12-06T00:00:00Z" });
    add("y", "recipe", { categories: "bakery", date_created: "2026-12-06T00:00:00Z" });
    add("z", "place", { categories: "bakery", status: "draft", date_created: "2026-12-06T00:00:00Z" });

    const order = await feed("place:bakery");
    expect(order).toEqual(["b", "d", "c", "e", "a"]);
    expect(await walk(order[0], "bakery")).toEqual(order);
    expect((await adjacent("b", "bakery")).prev).toBeNull();
    expect((await adjacent("d", "bakery")).prev).toEqual({ id: "b", title: "T-b" });
    // Previous steps back one at a time, the same list in reverse.
    const back = ["a"];
    for (let r = await adjacent("a", "bakery"); r.prev; r = await adjacent(r.prev.id, "bakery")) back.push(r.prev.id);
    expect(back).toEqual([...order].reverse());
    expect(await adjacent("a", "bakery")).toMatchObject({ kind: "place", category: "bakery", next: null });
  });

  it("uses the tag the reader came from when the item has it, otherwise the item's first tag", async () => {
    const { add, adjacent } = await boot();
    add("m", "place", { categories: "cafe,bakery", date_created: "2026-12-05T00:00:00Z" });
    add("n", "place", { categories: "bakery", date_created: "2026-12-04T00:00:00Z" });
    add("o", "place", { categories: "cafe", date_created: "2026-12-03T00:00:00Z" });
    expect(await adjacent("m", "bakery")).toMatchObject({ category: "bakery", next: { id: "n" } });
    expect(await adjacent("m")).toMatchObject({ category: "cafe", next: { id: "o" } });
    expect(await adjacent("m", "restaurant")).toMatchObject({ category: "cafe", next: { id: "o" } });
  });

  it("covers the whole type for an item without tags", async () => {
    const { add, walk } = await boot();
    add("p", "book", { date_created: "2026-12-05T00:00:00Z" });
    add("q", "book", { categories: "fiction", date_created: "2026-12-04T00:00:00Z" });
    add("r", "movie", { date_created: "2026-12-03T00:00:00Z" });
    expect(await walk("p")).toEqual(["p", "q"]);
  });

  it("has no neighbours for a draft, and hides another member's draft", async () => {
    const { add, adjacent, app } = await boot();
    add("s", "book", { status: "draft" });
    add("t", "book", { date_created: "2026-11-01T00:00:00Z" });
    expect((await request(app).get("/api/picks/s/adjacent")).status).toBe(404);
    expect(await adjacent("t")).toMatchObject({ prev: null, next: null });
  });
});
