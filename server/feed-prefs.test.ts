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
  let n = 0;
  const pick = (kind: string, title: string, categories: string[] = []) =>
    ctx.fake.schema.otts_picks.rows.push({
      id: `p${++n}`, member: ada.id, kind, title, creator: null, note: null, link_url: null, image_url: null, images: null,
      categories: categories.join(",") || null, status: "published", date_created: `2026-12-${String(10 + n).padStart(2, "0")}T00:00:00Z`, date_updated: null,
    });
  pick("movie", "Past Lives", ["drama"]);
  pick("book", "Small Things Like These", ["fiction"]);
  pick("book", "London Falling", ["crime_thriller"]);
  pick("place", "Çiya Sofrası", ["restaurant"]);
  pick("recipe", "Lentil soup", ["soup", "vegan"]);
  return ctx;
}

const titles = (res: request.Response) => res.body.picks.map((p: { title: string }) => p.title).sort();

describe("a member's home feed", () => {
  it("is saved on the member, normalised", async () => {
    const { app, fake } = await boot();
    const patch = await request(app)
      .patch("/api/me")
      .set("x-test-user", "user_ada")
      .send({ feed_filters: ["book:fiction", "movie", "activity", "movie:fiction", "recipe:soup", "recipe"] });
    expect(patch.status).toBe(200);
    expect(patch.body.feed_filters).toEqual(["movie", "book:fiction", "recipe"]);
    // Stored already clean, not only cleaned on the way out.
    expect(fake.schema.otts_members.rows[0]!.feed_filters).toEqual(["movie", "book:fiction", "recipe"]);
    const me = await request(app).get("/api/me").set("x-test-user", "user_ada");
    expect(me.body.member.feed_filters).toEqual(["movie", "book:fiction", "recipe"]);
    // And can be reset to everything.
    expect((await request(app).patch("/api/me").set("x-test-user", "user_ada").send({ feed_filters: [] })).body.feed_filters).toEqual([]);
    expect((await request(app).patch("/api/me").set("x-test-user", "user_ada").send({ feed_filters: "movie" })).status).toBe(400);
  });

  it("shows only the chosen kinds, and only the chosen tags of a narrowed kind", async () => {
    const { app } = await boot();
    const res = await request(app).get("/api/feed").query({ show: "movie,book:fiction,recipe" });
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(["Lentil soup", "Past Lives", "Small Things Like These"]);
  });

  it("a tag-narrowed kind matches any of its chosen tags", async () => {
    const { app } = await boot();
    const res = await request(app).get("/api/feed").query({ show: "book:fiction,book:crime_thriller" });
    expect(titles(res)).toEqual(["London Falling", "Small Things Like These"]);
  });

  it("nothing valid, or no choice at all, is everything; a kind's own tab ignores the choice", async () => {
    const { app } = await boot();
    expect((await request(app).get("/api/feed").query({ show: "nonsense,activity" })).body.picks).toHaveLength(5);
    expect((await request(app).get("/api/feed")).body.picks).toHaveLength(5);
    expect(titles(await request(app).get("/api/feed").query({ kind: "place", show: "movie" }))).toEqual(["Çiya Sofrası"]);
  });
});
