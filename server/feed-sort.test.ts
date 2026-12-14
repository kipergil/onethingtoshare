/**
 * Sorting the feed (name, date, likes) and stepping Previous / Next in the same order;
 * the like count each pick stores so the feed can sort by it.
 */
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { FEED_SORTS } from "../shared/enums.js";
import { currentSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

const as = (user: string) => ({ "x-test-user": user });

async function boot() {
  const ctx = await setup(currentSchema());
  cleanup.push(ctx.fake.close);
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  seedMember(ctx.fake, { external_user_id: "user_eve", username: "eve" });
  const add = (id: string, title: string, date: string, likes: number, extra: Record<string, unknown> = {}) =>
    ctx.fake.schema.otts_picks.rows.push({
      id, member: ada.id, kind: "place", title, creator: null, note: null, link_url: null, image_url: null,
      images: null, categories: "bakery", my_one: null, former_my_one: null, status: "published",
      date_created: date, date_updated: null, completeness: 0, like_count: likes, ...extra,
    });
  const feed = async (sort: string) =>
    ((await request(ctx.app).get(`/api/feed?show=place&sort=${sort}`)).body.picks as Array<{ id: string }>).map((p) => p.id);
  const adjacent = async (id: string, sort: string) => (await request(ctx.app).get(`/api/picks/${id}/adjacent?category=bakery&sort=${sort}`)).body;
  const walk = async (start: string, sort: string, dir: "next" | "prev" = "next") => {
    const seen = [start];
    for (let r = await adjacent(start, sort); r[dir]; r = await adjacent(r[dir].id, sort)) seen.push(r[dir].id);
    return seen;
  };
  return { ...ctx, add, feed, adjacent, walk };
}

function seed(add: Awaited<ReturnType<typeof boot>>["add"]) {
  add("a", "Börek House", "2026-12-05T00:00:00Z", 2);
  add("b", "Apple Bakery", "2026-12-03T00:00:00Z", 5, { image_url: "https://i.example/b.jpg", completeness: 1 });
  add("c", "Crumbs", "2026-12-04T00:00:00Z", 0);
  add("d", "Dough", "2026-12-04T00:00:00Z", 2); // same time as c, same likes as a
  add("e", "Apple Bakery", "2026-12-01T00:00:00Z", 0); // same name as b
}

const EXPECTED: Record<(typeof FEED_SORTS)[number], string[]> = {
  best: ["b", "a", "d", "c", "e"],
  title: ["b", "e", "a", "c", "d"],
  newest: ["a", "d", "c", "b", "e"],
  oldest: ["e", "b", "d", "c", "a"],
  most_liked: ["b", "a", "d", "c", "e"],
  least_liked: ["c", "e", "a", "d", "b"],
};

describe("feed sorting", () => {
  it("orders by name, date and likes, each falling back on newest, then id", async () => {
    const { add, feed } = await boot();
    seed(add);
    for (const sort of FEED_SORTS) expect([sort, await feed(sort)]).toEqual([sort, EXPECTED[sort]]);
  });

  it("defaults to best first, and refuses an unknown order", async () => {
    const { add, feed, app } = await boot();
    seed(add);
    expect(((await request(app).get("/api/feed?show=place")).body.picks as Array<{ id: string }>).map((p) => p.id)).toEqual(EXPECTED.best);
    expect((await request(app).get("/api/feed?sort=random")).status).toBe(400);
    expect(await feed("best")).toEqual(EXPECTED.best);
  });

  it("Previous / Next follow the chosen order, both ways, ties included", async () => {
    const { add, walk } = await boot();
    seed(add);
    for (const sort of FEED_SORTS) {
      const order = EXPECTED[sort];
      expect([sort, await walk(order[0], sort)]).toEqual([sort, order]);
      expect([sort, await walk(order[order.length - 1], sort, "prev")]).toEqual([sort, [...order].reverse()]);
    }
  });
});

describe("stored like count", () => {
  it("follows likes, unlikes and dislikes, counting each member once", async () => {
    const { add, fake, app } = await boot();
    add("p", "Pie", "2026-12-01T00:00:00Z", 0);
    const stored = () => fake.schema.otts_picks.rows.find((r) => r.id === "p")!.like_count;
    await request(app).put("/api/picks/p/like").set(as("user_bob"));
    await request(app).put("/api/picks/p/like").set(as("user_bob"));
    expect(stored()).toBe(1);
    await request(app).put("/api/picks/p/like").set(as("user_eve"));
    expect(stored()).toBe(2);
    await request(app).put("/api/picks/p/dislike").set(as("user_eve"));
    expect(stored()).toBe(1);
    await request(app).delete("/api/picks/p/like").set(as("user_bob"));
    expect(stored()).toBe(0);
  });
});
