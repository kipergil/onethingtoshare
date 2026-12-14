/**
 * Likes and comments: who may see, like, comment and delete; one like per member;
 * and serving while the migration that adds the collections is still pending.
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
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  const bob = seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  const eve = seedMember(ctx.fake, { external_user_id: "user_eve", username: "eve" });
  const root = seedMember(ctx.fake, { external_user_id: "user_root", username: "root", is_admin: true });
  const pick = (id: string, status: "published" | "draft") =>
    ctx.fake.schema.otts_picks.rows.push({
      id, member: ada.id, kind: "book", title: `Book ${id}`, creator: null, note: null, link_url: null,
      image_url: null, images: [], status, date_created: "2026-12-01T00:00:00Z", date_updated: null,
    });
  pick("p1", "published");
  pick("draft1", "draft");
  return { ...ctx, ada, bob, eve, root };
}

const as = (user: string) => ({ "x-test-user": user });

describe("likes", () => {
  it("counts one like per member, however many times they tap", async () => {
    const { app, fake } = await boot();
    for (let i = 0; i < 3; i++) {
      const res = await request(app).put("/api/picks/p1/like").set(as("user_bob"));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ likes: 1, liked: true, dislikes: 0, disliked: false });
    }
    expect(fake.schema.otts_likes.rows).toHaveLength(1);

    await request(app).put("/api/picks/p1/like").set(as("user_eve"));
    const seen = await request(app).get("/api/picks/p1/social").set(as("user_bob"));
    expect(seen.body).toMatchObject({ available: true, likes: 2, liked: true, can_interact: true });

    const off = await request(app).delete("/api/picks/p1/like").set(as("user_bob"));
    expect(off.body).toEqual({ likes: 1, liked: false, dislikes: 0, disliked: false });
    // Unliking again is harmless.
    expect((await request(app).delete("/api/picks/p1/like").set(as("user_bob"))).body).toEqual({ likes: 1, liked: false, dislikes: 0, disliked: false });
  });

  it("signed-out visitors see the count but cannot like", async () => {
    const { app } = await boot();
    await request(app).put("/api/picks/p1/like").set(as("user_bob"));
    const seen = await request(app).get("/api/picks/p1/social");
    expect(seen.body).toMatchObject({ likes: 1, liked: false, can_interact: false });
    expect((await request(app).put("/api/picks/p1/like")).status).toBe(401);
  });

  it("drafts cannot be liked, and stay hidden from everyone but their owner", async () => {
    const { app } = await boot();
    expect((await request(app).put("/api/picks/draft1/like").set(as("user_bob"))).status).toBe(404);
    expect((await request(app).get("/api/picks/draft1/social").set(as("user_bob"))).status).toBe(404);
    expect((await request(app).put("/api/picks/draft1/like").set(as("user_ada"))).status).toBe(403);
    const own = await request(app).get("/api/picks/draft1/social").set(as("user_ada"));
    expect(own.body).toMatchObject({ available: true, can_interact: false });
  });
});

describe("comments", () => {
  it("stores a trimmed comment from a member and shows it to everyone", async () => {
    const { app, fake, bob } = await boot();
    const res = await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "  Loved it.\r\n\r\n\r\n\r\nReally.  " });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ body: "Loved it.\n\nReally.", member: { username: "bob" }, can_delete: true });
    expect(fake.schema.otts_comments.rows[0]).toMatchObject({ pick: "p1", member: bob.id });

    const anon = await request(app).get("/api/picks/p1/social");
    expect(anon.body.comments).toHaveLength(1);
    expect(anon.body.comments[0]).toMatchObject({ body: "Loved it.\n\nReally.", can_delete: false });
  });

  it("refuses an empty, an over-long, or an unexpected payload, and anyone signed out", async () => {
    const { app, fake } = await boot();
    expect((await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "   " })).status).toBe(400);
    expect((await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "x".repeat(1001) })).status).toBe(400);
    expect((await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "hi", member: "someone" })).status).toBe(400);
    expect((await request(app).post("/api/picks/p1/comments").send({ body: "hi" })).status).toBe(401);
    expect((await request(app).post("/api/picks/draft1/comments").set(as("user_ada")).send({ body: "hi" })).status).toBe(403);
    expect(fake.schema.otts_comments.rows).toHaveLength(0);
  });

  it("can be deleted by its author, the pick's owner or an admin — nobody else", async () => {
    const { app, fake } = await boot();
    const post = async () => (await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "hi" })).body.id as string;

    const c1 = await post();
    expect((await request(app).delete(`/api/comments/${c1}`).set(as("user_eve"))).status).toBe(403);
    const eveView = await request(app).get("/api/picks/p1/social").set(as("user_eve"));
    expect(eveView.body.comments[0].can_delete).toBe(false);
    const adaView = await request(app).get("/api/picks/p1/social").set(as("user_ada"));
    expect(adaView.body.comments[0].can_delete).toBe(true);

    expect((await request(app).delete(`/api/comments/${c1}`).set(as("user_bob"))).status).toBe(204);
    expect((await request(app).delete(`/api/comments/${await post()}`).set(as("user_ada"))).status).toBe(204);
    expect((await request(app).delete(`/api/comments/${await post()}`).set(as("user_root"))).status).toBe(204);
    expect(fake.schema.otts_comments.rows).toHaveLength(0);
  });

  it("go away with their pick", async () => {
    const { app, fake } = await boot();
    await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "hi" });
    await request(app).put("/api/picks/p1/like").set(as("user_bob"));
    expect((await request(app).delete("/api/picks/p1").set(as("user_ada"))).status).toBe(204);
    expect(fake.schema.otts_comments.rows).toHaveLength(0);
    expect(fake.schema.otts_likes.rows).toHaveLength(0);
  });
});

describe("before the migration adds likes and comments", () => {
  it("still serves the item page, says likes are unavailable, and refuses writes without touching Directus", async () => {
    const { app, fake } = await boot(oldSchema());
    const seen = await request(app).get("/api/picks/p1/social").set(as("user_bob"));
    expect(seen.status).toBe(200);
    expect(seen.body).toEqual({ available: false, likes: 0, liked: false, dislikes: 0, disliked: false, dislikes_available: false, can_interact: false, comments: [] });
    expect((await request(app).get("/api/picks/p1").set(as("user_bob"))).status).toBe(200);

    const before = fake.requests.length;
    expect((await request(app).put("/api/picks/p1/like").set(as("user_bob"))).status).toBe(503);
    expect((await request(app).post("/api/picks/p1/comments").set(as("user_bob")).send({ body: "hi" })).status).toBe(503);
    const writes = fake.requests.slice(before).filter((r) => r.method !== "GET");
    expect(writes).toEqual([]);

    const status = await request(app).get("/api/app-status");
    expect(status.body.status).toBe("degraded");
    expect(status.body.pendingMigration).toEqual(expect.arrayContaining(["otts_comments", "otts_likes"]));
  });
});

describe("dislikes", () => {
  it("counts one dislike per member, separately from likes", async () => {
    const { app, fake } = await boot();
    await request(app).put("/api/picks/p1/like").set(as("user_eve"));
    for (let i = 0; i < 2; i++) {
      const res = await request(app).put("/api/picks/p1/dislike").set(as("user_bob"));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ likes: 1, liked: false, dislikes: 1, disliked: true });
    }
    expect(fake.schema.otts_dislikes.rows).toHaveLength(1);
    const seen = await request(app).get("/api/picks/p1/social");
    expect(seen.body).toMatchObject({ likes: 1, dislikes: 1, disliked: false, dislikes_available: true });
    const off = await request(app).delete("/api/picks/p1/dislike").set(as("user_bob"));
    expect(off.body).toEqual({ likes: 1, liked: false, dislikes: 0, disliked: false });
  });

  it("a like and a dislike from one member exclude each other", async () => {
    const { app, fake, bob } = await boot();
    await request(app).put("/api/picks/p1/like").set(as("user_bob"));
    const disliked = await request(app).put("/api/picks/p1/dislike").set(as("user_bob"));
    expect(disliked.body).toEqual({ likes: 0, liked: false, dislikes: 1, disliked: true });
    // The like is gone, so it's no longer a favorite either.
    expect(fake.schema.otts_likes.rows.filter((r) => r.member === bob.id)).toHaveLength(0);
    const liked = await request(app).put("/api/picks/p1/like").set(as("user_bob"));
    expect(liked.body).toEqual({ likes: 1, liked: true, dislikes: 0, disliked: false });
    expect(fake.schema.otts_dislikes.rows).toHaveLength(0);
  });

  it("counts a member holding both (a race) as a like only", async () => {
    const { app, fake, bob } = await boot();
    fake.schema.otts_likes.rows.push({ id: "l1", pick: "p1", member: bob.id, key: `p1:${bob.id}`, date_created: "2026-12-01T00:00:00Z" });
    fake.schema.otts_dislikes.rows.push({ id: "d1", pick: "p1", member: bob.id, key: `p1:${bob.id}`, date_created: "2026-12-01T00:00:00Z" });
    expect((await request(app).get("/api/picks/p1/social").set(as("user_bob"))).body).toMatchObject({ likes: 1, liked: true, dislikes: 0, disliked: false });
  });

  it("needs a signed-in member and a published pick", async () => {
    const { app } = await boot();
    expect((await request(app).put("/api/picks/p1/dislike")).status).toBe(401);
    expect((await request(app).put("/api/picks/draft1/dislike").set(as("user_ada"))).status).toBe(403);
    expect((await request(app).put("/api/picks/draft1/dislike").set(as("user_bob"))).status).toBe(404);
  });

  it("before the dislikes migration, likes still work and dislikes say not yet", async () => {
    const schema = currentSchema();
    delete (schema as Record<string, unknown>).otts_dislikes;
    const { app, fake } = await boot(schema);
    const liked = await request(app).put("/api/picks/p1/like").set(as("user_bob"));
    expect(liked.body).toEqual({ likes: 1, liked: true, dislikes: 0, disliked: false });
    expect((await request(app).get("/api/picks/p1/social")).body).toMatchObject({ available: true, dislikes_available: false, likes: 1 });
    const before = fake.requests.length;
    expect((await request(app).put("/api/picks/p1/dislike").set(as("user_bob"))).status).toBe(503);
    expect(fake.requests.slice(before).filter((r) => r.method !== "GET")).toEqual([]);
  });
});

describe("favorites", () => {
  const like = (fake: Awaited<ReturnType<typeof boot>>["fake"], pick: string, member: string, at: string) =>
    fake.schema.otts_likes.rows.push({ id: `${pick}-${member}`, pick, member, key: `${pick}:${member}`, date_created: at });

  it("lists the member's liked picks, most recently liked first, and nobody else's", async () => {
    const { app, fake, ada, bob, eve } = await boot();
    fake.schema.otts_picks.rows.push(
      { id: "p2", member: eve.id, kind: "movie", title: "Second", creator: null, note: null, link_url: null, image_url: null, images: [], status: "published", date_created: "2026-12-02T00:00:00Z", date_updated: null },
      { id: "p3", member: ada.id, kind: "place", title: "Not liked", creator: null, note: null, link_url: null, image_url: null, images: [], status: "published", date_created: "2026-12-03T00:00:00Z", date_updated: null },
    );
    like(fake, "p1", bob.id, "2026-12-05T00:00:00Z");
    like(fake, "p2", bob.id, "2026-12-06T00:00:00Z");
    like(fake, "p3", eve.id, "2026-12-06T00:00:00Z");

    const res = await request(app).get("/api/me/favorites").set(as("user_bob"));
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(true);
    expect(res.body.picks.map((p: { id: string }) => p.id)).toEqual(["p2", "p1"]);
    expect(res.body.picks[0]).toMatchObject({ title: "Second", member: { id: eve.id } });

    await request(app).delete("/api/picks/p2/like").set(as("user_bob"));
    const after = await request(app).get("/api/me/favorites").set(as("user_bob"));
    expect(after.body.picks.map((p: { id: string }) => p.id)).toEqual(["p1"]);
  });

  it("hides a liked pick its owner has since turned back into a draft", async () => {
    const { app, fake, bob } = await boot();
    like(fake, "p1", bob.id, "2026-12-05T00:00:00Z");
    like(fake, "draft1", bob.id, "2026-12-06T00:00:00Z");
    const res = await request(app).get("/api/me/favorites").set(as("user_bob"));
    expect(res.body.picks.map((p: { id: string }) => p.id)).toEqual(["p1"]);
  });

  it("is private to a signed-in member, and empty before the migration", async () => {
    expect((await request((await boot()).app).get("/api/me/favorites")).status).toBe(401);
    const old = await boot(oldSchema());
    const res = await request(old.app).get("/api/me/favorites").set(as("user_bob"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ available: false, picks: [] });
  });
});
