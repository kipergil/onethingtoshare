import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema, oldSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot(schema = currentSchema()) {
  const ctx = await setup(schema);
  cleanup.push(ctx.fake.close);
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  let n = 0;
  const add = (title: string, extra: Record<string, unknown> = {}) =>
    ctx.fake.schema.otts_picks.rows.push({
      id: `p${++n}`, member: ada.id, kind: "book", title, creator: null, note: null, link_url: null, image_url: null, images: null,
      categories: null, my_one: null, former_my_one: null, status: "published",
      date_created: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(), date_updated: null, ...extra,
    });
  const get = (query = "", user?: string) => {
    const r = request(ctx.app).get(`/api/members/ada${query}`);
    return user ? r.set("x-test-user", user) : r;
  };
  return { ...ctx, add, get };
}

describe("GET /api/members/:username — paged", () => {
  it("sends 24 at a time, newest first, with the total and whether more follow", async () => {
    const { add, get } = await boot();
    for (let i = 1; i <= 30; i++) add(`Book ${i}`);
    const one = (await get()).body;
    expect(one.picks).toHaveLength(24);
    expect(one.picks[0].title).toBe("Book 30");
    expect(one).toMatchObject({ page: 1, hasMore: true, total: 30 });
    const two = (await get("?page=2")).body;
    expect(two.picks.map((p: { title: string }) => p.title)).toEqual(["Book 6", "Book 5", "Book 4", "Book 3", "Book 2", "Book 1"]);
    expect(two).toMatchObject({ page: 2, hasMore: false, total: 30 });
  });

  it("counts and shows drafts only to their owner", async () => {
    const { add, get } = await boot();
    add("Public");
    add("Private", { status: "draft" });
    const visitor = (await get()).body;
    expect(visitor.total).toBe(1);
    expect(visitor.picks.map((p: { title: string }) => p.title)).toEqual(["Public"]);
    const owner = (await get("", "user_ada")).body;
    expect(owner.total).toBe(2);
  });

  it("sends their ones with page 1 only", async () => {
    const { add, get } = await boot();
    for (let i = 1; i <= 30; i++) add(`Book ${i}`, i === 1 ? { my_one: "*" } : {});
    expect((await get()).body.ones.map((p: { title: string }) => p.title)).toEqual(["Book 1"]);
    expect((await get("?page=2")).body.ones).toEqual([]);
  });

  it("refuses a nonsense page", async () => {
    const { get } = await boot();
    expect((await get("?page=0")).status).toBe(400);
  });

  it("still serves on the schema from before categories and my-one existed", async () => {
    const { add, get } = await boot(oldSchema());
    expect((await get()).status).toBe(200);
  });
});
