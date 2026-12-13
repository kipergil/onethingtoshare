/**
 * Categories (tags) on picks: they must belong to the pick's kind, a kind change keeps
 * only the tags that fit, the feed filters by them, and everything still works before
 * the migration that adds the field. Picks of a retired kind are left out.
 */
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema, oldSchema, type FakeSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot(schema: FakeSchema = currentSchema()) {
  const ctx = await setup(schema);
  cleanup.push(ctx.fake.close);
  seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  return ctx;
}
const ada = { "x-test-user": "user_ada" };

describe("categories on a pick", () => {
  it("saves the kind's own categories, once each, in the order given", async () => {
    const { app, fake } = await boot();
    const res = await request(app).post("/api/picks").set(ada).send({ kind: "movie", title: "Past Lives", categories: ["romance", "drama", "romance"] });
    expect(res.status).toBe(201);
    expect(res.body.categories).toEqual(["romance", "drama"]);
    expect(fake.schema.otts_picks.rows[0].categories).toEqual(["romance", "drama"]);
  });

  it("refuses a category from another kind, an unknown one, and too many", async () => {
    const { app, fake } = await boot();
    const pop = await request(app).post("/api/picks").set(ada).send({ kind: "movie", title: "X", categories: ["drama", "pop"] });
    expect(pop.status).toBe(400);
    expect(pop.body.error).toBe('"pop" isn\'t a category for movies');
    expect((await request(app).post("/api/picks").set(ada).send({ kind: "book", title: "X", categories: ["nonsense"] })).status).toBe(400);
    const six = ["action", "comedy", "drama", "crime", "horror", "war"];
    expect((await request(app).post("/api/picks").set(ada).send({ kind: "movie", title: "X", categories: six })).status).toBe(400);
    expect(fake.schema.otts_picks.rows).toHaveLength(0);
  });

  it("checks an edit against the pick's kind, and a kind change keeps only the tags that fit", async () => {
    const { app, fake } = await boot();
    const { body: pick } = await request(app).post("/api/picks").set(ada).send({ kind: "movie", title: "X", categories: ["comedy", "western"] });
    expect((await request(app).patch(`/api/picks/${pick.id}`).set(ada).send({ categories: ["jazz"] })).status).toBe(400);

    const series = await request(app).patch(`/api/picks/${pick.id}`).set(ada).send({ kind: "series" });
    expect(series.body).toMatchObject({ kind: "series", categories: ["comedy", "western"] });
    const music = await request(app).patch(`/api/picks/${pick.id}`).set(ada).send({ kind: "music" });
    expect(music.body).toMatchObject({ kind: "music", categories: [] });
    // Dropped in the database too, not only hidden in the response.
    expect(fake.schema.otts_picks.rows[0].categories).toEqual([]);
    const both = await request(app).patch(`/api/picks/${pick.id}`).set(ada).send({ kind: "book", categories: ["poetry"] });
    expect(both.body).toMatchObject({ kind: "book", categories: ["poetry"] });
    // Editing the title leaves the tags alone.
    const titled = await request(app).patch(`/api/picks/${pick.id}`).set(ada).send({ title: "Y" });
    expect(titled.body.categories).toEqual(["poetry"]);
  });
});

describe("the feed by category", () => {
  it("shows only the kind's picks tagged with it", async () => {
    const { app } = await boot();
    for (const [title, categories] of [["A", ["drama"]], ["B", ["comedy", "drama"]], ["C", ["comedy"]]] as const) {
      await request(app).post("/api/picks").set(ada).send({ kind: "movie", title, categories });
    }
    await request(app).post("/api/picks").set(ada).send({ kind: "podcast", title: "D", categories: ["comedy"] });
    const res = await request(app).get("/api/feed?kind=movie&category=comedy");
    expect(res.status).toBe(200);
    expect(res.body.picks.map((p: { title: string }) => p.title).sort()).toEqual(["B", "C"]);
    expect((await request(app).get("/api/feed?category=comedy")).status).toBe(400);
    expect((await request(app).get("/api/feed?kind=movie&category=pop")).status).toBe(400);
  });
});

describe("before the migration adds categories", () => {
  it("still saves a pick (without its tags), and a category filter finds nothing instead of failing", async () => {
    const { app, fake } = await boot(oldSchema());
    const res = await request(app).post("/api/picks").set(ada).send({ kind: "movie", title: "X", categories: ["drama"] });
    expect(res.status).toBe(201);
    expect(fake.schema.otts_picks.rows).toHaveLength(1);
    expect(res.body.categories).toBeUndefined();
    const feed = await request(app).get("/api/feed?kind=movie&category=drama");
    expect(feed.status).toBe(200);
    expect(feed.body.picks).toEqual([]);
  });
});

describe("retired kinds", () => {
  it("are left out of the feed and profiles, and their pages are not found", async () => {
    const { app, fake } = await boot();
    const ada = fake.schema.otts_members.rows[0];
    fake.schema.otts_picks.rows.push({
      id: "old1", member: ada.id, kind: "activity", title: "Walk", creator: null, note: null, link_url: null,
      image_url: null, images: [], categories: [], status: "published", date_created: "2026-12-01T00:00:00Z", date_updated: null,
    });
    await request(app).post("/api/picks").set({ "x-test-user": "user_ada" }).send({ kind: "book", title: "Kept" });
    expect((await request(app).get("/api/feed")).body.picks.map((p: { title: string }) => p.title)).toEqual(["Kept"]);
    expect((await request(app).get("/api/members/ada")).body.picks).toHaveLength(1);
    expect((await request(app).get("/api/picks/old1")).status).toBe(404);
  });
});
