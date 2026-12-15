/**
 * The deploy outran the migration: Directus still holds the OLD schema
 * (no picks.images, no likes or comments). The app must keep serving,
 * create exactly one row per request, and say so on the health route.
 */
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema, oldSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot(schema = oldSchema()) {
  const ctx = await setup(schema);
  cleanup.push(ctx.fake.close);
  return ctx;
}

describe("serving on the old schema", () => {
  it("reports degraded with the fields pending a migration", async () => {
    const { app } = await boot();
    const res = await request(app).get("/api/app-status");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("degraded");
    expect(res.body.pendingMigration).toEqual(["otts_change_requests", "otts_change_requests.pick_title", "otts_change_requests.type", "otts_collections", "otts_comments", "otts_dislikes", "otts_likes", "otts_members.email", "otts_members.feed_filters", "otts_members.role", "otts_picks.categories", "otts_picks.completeness", "otts_picks.former_my_one", "otts_picks.images", "otts_picks.like_count", "otts_picks.my_one", "otts_picks.note_en", "otts_picks.note_tr", "otts_picks.search_text", "otts_picks.title_en", "otts_picks.title_tr"]);
  });

  it("reports healthy on the current schema", async () => {
    const { app } = await boot(currentSchema());
    const res = await request(app).get("/api/app-status");
    expect(res.body).toMatchObject({ status: "healthy", pendingMigration: [], directus: "ok" });
  });

  it("serves the feed, profiles and the signed-in member", async () => {
    const { app, fake } = await boot();
    const ada = seedMember(fake, { external_user_id: "user_ada", username: "ada" });
    fake.schema.otts_picks.rows.push({
      id: "p1", member: ada.id, kind: "book", title: "London Falling", creator: "Patrick Radden Keefe",
      note: null, link_url: null, status: "published", date_created: "2026-12-01T00:00:00Z", date_updated: null,
    });

    const feed = await request(app).get("/api/feed");
    expect(feed.status).toBe(200);
    expect(feed.body.picks).toHaveLength(1);
    expect(feed.body.picks[0]).toMatchObject({ title: "London Falling", member: { username: "ada" } });

    expect((await request(app).get("/api/members/ada")).status).toBe(200);
    const me = await request(app).get("/api/me").set("x-test-user", "user_ada");
    expect(me.status).toBe(200);
    expect(me.body.member.username).toBe("ada");
    expect(me.body.member.feed_filters).toEqual([]);

    // A feed narrowed to some tags shows those kinds whole until tags exist.
    const mine = await request(app).get("/api/feed").query({ show: "book:fiction" });
    expect(mine.status).toBe(200);
    expect(mine.body.picks.map((p: { title: string }) => p.title)).toEqual(["London Falling"]);
  });

  it("creates a pick exactly once even when the payload carries fields the schema lacks", async () => {
    const { app, fake } = await boot();
    seedMember(fake, { external_user_id: "user_ada", username: "ada" });
    const image = await request(app).post("/api/uploads").set("x-test-user", "user_ada").set("content-type", "image/png")
      .send(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]));
    expect(image.status).toBe(201);

    const res = await request(app)
      .post("/api/picks")
      .set("x-test-user", "user_ada")
      .send({ kind: "place", title: "Hampstead Heath", images: [image.body.id], image_url: "https://example.com/heath.jpg" });

    expect(res.status).toBe(201);
    expect(res.body.title).toBe("Hampstead Heath");
    expect(res.body.images).toBeUndefined();
    expect(fake.schema.otts_picks.rows).toHaveLength(1);
    const creates = fake.requests.filter((r) => r.method === "POST" && r.collection === "otts_picks");
    expect(creates).toHaveLength(1);
    expect(creates[0].fields).not.toContain("images");
  });

  it("updates a pick and signs up a new member through the JIT path", async () => {
    const { app, fake } = await boot();
    const created = await request(app).post("/api/picks").set("x-test-user", "user_new").send({ kind: "movie", title: "The Odyssey" });
    expect(created.status).toBe(201);
    expect(fake.schema.otts_members.rows).toHaveLength(1);
    expect(fake.schema.otts_members.rows[0].username).toBe("ada-lovelace");

    const patched = await request(app)
      .patch(`/api/picks/${created.body.id}`)
      .set("x-test-user", "user_new")
      .send({ creator: "Christopher Nolan", images: [] });
    expect(patched.status).toBe(200);
    expect(patched.body.creator).toBe("Christopher Nolan");
  });
});
