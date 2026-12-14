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
  const bob = seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  let n = 0;
  const add = (member: string, title: string, extra: Record<string, unknown> = {}) => {
    const id = `p${++n}`;
    ctx.fake.schema.otts_picks.rows.push({
      id, member, kind: "book", title, creator: null, note: null, link_url: null, image_url: null, images: null,
      categories: null, my_one: null, former_my_one: null, status: "published",
      date_created: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(), date_updated: null, ...extra,
    });
    return id;
  };
  const like = (pick: string, member: string, minute: number) =>
    ctx.fake.schema.otts_likes.rows.push({ id: `${pick}-${member}`, pick, member, key: `${pick}:${member}`, date_created: new Date(Date.UTC(2026, 1, 1, 0, minute)).toISOString() });
  const get = (path: string, user = "user_ada") => request(ctx.app).get(path).set("x-test-user", user);
  return { ...ctx, ada, bob, add, like, get };
}

describe("GET /api/me/picks — paged", () => {
  it("sends 24 at a time, newest first, drafts included, with the total", async () => {
    const { ada, bob, add, get } = await boot();
    for (let i = 1; i <= 29; i++) add(ada.id, `Book ${i}`);
    add(ada.id, "My draft", { status: "draft" });
    add(bob.id, "Bob's book");
    const one = (await get("/api/me/picks")).body;
    expect(one.picks).toHaveLength(24);
    expect(one.picks[0].title).toBe("My draft");
    expect(one).toMatchObject({ page: 1, hasMore: true, total: 30 });
    const two = (await get("/api/me/picks?page=2")).body;
    expect(two.picks.map((p: { title: string }) => p.title)).toEqual(["Book 6", "Book 5", "Book 4", "Book 3", "Book 2", "Book 1"]);
    expect(two).toMatchObject({ page: 2, hasMore: false, total: 30 });
  });

  it("counts each kind across every page (not just the one sent), on page 1 only", async () => {
    const { ada, bob, add, get } = await boot();
    for (let i = 1; i <= 26; i++) add(ada.id, `Place ${i}`, { kind: "place" });
    add(ada.id, "A film", { kind: "movie", status: "draft" });
    add(ada.id, "Gone", { kind: "activity" }); // a retired kind: not offered any more
    add(bob.id, "Bob's film", { kind: "movie" });
    const one = (await get("/api/me/picks")).body;
    expect(one.counts).toEqual({ place: 26, movie: 1 });
    expect((await get("/api/me/picks?page=2")).body.counts).toEqual({});
  });

  it("narrows to a kind, a status and words, with the narrowed total (counts stay whole)", async () => {
    const { ada, bob, add, get } = await boot();
    add(ada.id, "Dune", { kind: "book", note: "desert epic" });
    add(ada.id, "Dune", { kind: "movie" });
    add(ada.id, "Sapiens", { kind: "book", status: "draft" });
    add(bob.id, "Dune by Bob", { kind: "book" });
    const titles = async (q: string) => {
      const body = (await get(`/api/me/picks?${q}`)).body;
      return { titles: body.picks.map((p: { title: string; kind: string }) => `${p.title}/${p.kind}`), total: body.total };
    };
    expect(await titles("kind=book")).toEqual({ titles: ["Sapiens/book", "Dune/book"], total: 2 });
    expect(await titles("status=draft")).toEqual({ titles: ["Sapiens/book"], total: 1 });
    expect(await titles("q=desert")).toEqual({ titles: ["Dune/book"], total: 1 });
    expect(await titles("q=dune&kind=movie")).toEqual({ titles: ["Dune/movie"], total: 1 });
    expect((await get("/api/me/picks?kind=book")).body.counts).toEqual({ book: 2, movie: 1 });
    expect((await get("/api/me/picks?kind=nope")).status).toBe(400);
  });

  it("is private to a signed-in member, and refuses a nonsense page", async () => {
    const { app, get } = await boot();
    expect((await request(app).get("/api/me/picks")).status).toBe(401);
    expect((await get("/api/me/picks?page=0")).status).toBe(400);
  });
});

describe("GET /api/me/favorites — paged", () => {
  it("pages the liked items, most recently liked first, with the total", async () => {
    const { ada, bob, add, like, get } = await boot();
    for (let i = 1; i <= 26; i++) like(add(bob.id, `Liked ${i}`), ada.id, i);
    like(add(ada.id, "Someone else's like"), bob.id, 30);
    const one = (await get("/api/me/favorites")).body;
    expect(one.picks).toHaveLength(24);
    expect(one.picks[0].title).toBe("Liked 26");
    expect(one).toMatchObject({ available: true, page: 1, hasMore: true, total: 26 });
    const two = (await get("/api/me/favorites?page=2")).body;
    expect(two.picks.map((p: { title: string }) => p.title)).toEqual(["Liked 2", "Liked 1"]);
    expect(two).toMatchObject({ page: 2, hasMore: false, total: 26 });
  });
});
