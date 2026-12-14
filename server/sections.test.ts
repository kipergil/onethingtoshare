/**
 * The feed's spotlight: trending this week (likes, and comments counted double), the newest,
 * and the most liked ever. Published picks only, six each, cached like "More like this".
 */
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema, oldSchema } from "./test/fake-directus.js";
import { SIMILAR_CACHE_CONTROL } from "./routes.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

async function boot(schema = currentSchema()) {
  const ctx = await setup(schema);
  cleanup.push(ctx.fake.close);
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  let n = 0;
  const pick = (id: string, o: { status?: string; image?: boolean; kind?: string } = {}) =>
    ctx.fake.schema.otts_picks.rows.push({
      id, member: ada.id, kind: o.kind ?? "book", title: `T ${id}`, creator: null, note: null, link_url: null,
      image_url: o.image ? "https://example.com/a.jpg" : null, images: null, categories: null, completeness: 0,
      status: o.status ?? "published",
      // Later ids are newer.
      date_created: new Date(Date.UTC(2026, 0, 1, 0, n++)).toISOString(), date_updated: null,
    });
  let r = 0;
  const like = (pickId: string, when = ago(DAY)) =>
    ctx.fake.schema.otts_likes.rows.push({ id: `l${r++}`, pick: pickId, member: ada.id, key: `k${r}`, date_created: when });
  const comment = (pickId: string, when = ago(DAY)) =>
    ctx.fake.schema.otts_comments.rows.push({ id: `c${r++}`, pick: pickId, member: ada.id, body: "yes", date_created: when });
  return { ...ctx, pick, like, comment };
}

const ids = (items: Array<{ pick: { id: string } }>) => items.map((i) => i.pick.id);

describe("feed sections", () => {
  it("ranks trending by this week's likes and comments, with comments counted double", async () => {
    const { app, pick, like, comment } = await boot();
    for (const id of ["a", "b", "c", "old"]) pick(id);
    like("a"); like("a"); like("a"); // 3
    comment("b"); comment("b"); // 4
    like("c"); comment("c"); // 3, but fewer likes than a
    for (let i = 0; i < 9; i++) like("old", ago(30 * DAY)); // last month: not trending
    const res = await request(app).get("/api/feed/sections");
    expect(res.status).toBe(200);
    expect(ids(res.body.trending).slice(0, 3)).toEqual(["b", "a", "c"]);
    expect(res.body.trending[0]).toMatchObject({ likes: 0, comments: 2 });
    expect(res.body.trending[1]).toMatchObject({ likes: 3, comments: 0 });
    expect(ids(res.body.trending)).not.toContain("old");
  });

  it("ranks most loved by likes ever, and leaves out drafts", async () => {
    const { app, pick, like } = await boot();
    pick("old"); pick("new"); pick("draft", { status: "draft" });
    for (let i = 0; i < 5; i++) like("old", ago(90 * DAY));
    like("new"); like("new");
    for (let i = 0; i < 9; i++) like("draft");
    const res = await request(app).get("/api/feed/sections");
    expect(ids(res.body.loved)).toEqual(["old", "new"]);
    expect(res.body.loved[0].likes).toBe(5);
    expect(ids(res.body.trending)).not.toContain("draft");
  });

  it("tops up a quiet week with the newest picks with a picture, and lists the newest", async () => {
    const { app, pick, like } = await boot();
    pick("liked");
    for (let i = 0; i < 8; i++) pick(`p${i}`, { image: i % 2 === 0 });
    pick("draft", { status: "draft", image: true });
    like("liked");
    const res = await request(app).get("/api/feed/sections");
    expect(ids(res.body.trending)).toEqual(["liked", "p6", "p4", "p2", "p0"]);
    expect(ids(res.body.fresh)).toEqual(["p7", "p6", "p5", "p4", "p3", "p2"]);
  });

  it("shows at most six in each", async () => {
    const { app, pick, like } = await boot();
    for (let i = 0; i < 10; i++) {
      pick(`p${i}`, { image: true });
      like(`p${i}`);
    }
    const res = await request(app).get("/api/feed/sections");
    for (const k of ["trending", "fresh", "loved"]) expect(res.body[k]).toHaveLength(6);
  });

  it("works before likes and comments exist", async () => {
    const { app, pick } = await boot(oldSchema());
    pick("a", { image: true });
    const res = await request(app).get("/api/feed/sections");
    expect(res.status).toBe(200);
    expect(ids(res.body.trending)).toEqual(["a"]);
    expect(res.body.loved).toEqual([]);
  });

  it("is cached for everyone, and a new pick clears the cache", async () => {
    const { app, fake, pick } = await boot();
    pick("a");
    const first = await request(app).get("/api/feed/sections");
    expect(first.headers["cache-control"]).toBe(SIMILAR_CACHE_CONTROL);
    const reads = () => fake.requests.filter((r) => r.method === "GET" && r.collection === "otts_picks").length;
    const before = reads();
    await request(app).get("/api/feed/sections");
    expect(reads()).toBe(before);

    const made = await request(app).post("/api/picks").set("x-test-user", "user_ada").send({ kind: "book", title: "Fresh one", status: "published" });
    expect(made.status).toBe(201);
    const after = await request(app).get("/api/feed/sections");
    expect(after.body.fresh[0].pick.title).toBe("Fresh one");
  });
});
