import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { ANON_PREVIEW_LIMIT } from "../shared/preview.js";
import { currentSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot(count: number) {
  const ctx = await setup(currentSchema());
  cleanup.push(ctx.fake.close);
  const bob = seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  for (let i = 0; i < count; i++) {
    ctx.fake.schema.otts_picks.rows.push({
      id: `p${i}`, member: bob.id, kind: "book", title: `Book ${i}`, creator: null, note: null, link_url: null, image_url: null, images: null,
      categories: null, my_one: null, former_my_one: null, status: "published",
      date_created: `2026-12-01T00:${String(i % 60).padStart(2, "0")}:00Z`, date_updated: null,
    });
  }
  return ctx;
}

describe("signed-out preview of the feed", () => {
  it(`sends a visitor the first ${ANON_PREVIEW_LIMIT} only, with how many match in all`, async () => {
    const { app } = await boot(40);
    const res = await request(app).get("/api/feed");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ preview: true, hasMore: false, total: 40, page: 1 });
    expect(res.body.picks).toHaveLength(ANON_PREVIEW_LIMIT);
    expect(res.headers["cache-control"]).toContain("no-store");
  });

  it("refuses a visitor any later page, so the rest can't be paged through", async () => {
    const { app } = await boot(40);
    expect((await request(app).get("/api/feed?page=2")).status).toBe(401);
    expect((await request(app).get("/api/feed?kind=book&page=3")).status).toBe(401);
  });

  it("applies to searches and filters too", async () => {
    const { app } = await boot(40);
    const res = await request(app).get("/api/feed?kind=book&q=book");
    expect(res.body.picks).toHaveLength(ANON_PREVIEW_LIMIT);
    expect(res.body.total).toBe(40);
  });

  it("gives a member the full feed: pages of 24 and more to come", async () => {
    const { app } = await boot(40);
    const first = await request(app).get("/api/feed").set("x-test-user", "user_bob");
    expect(first.body.preview).toBeUndefined();
    expect(first.body.picks).toHaveLength(24);
    expect(first.body.hasMore).toBe(true);
    const second = await request(app).get("/api/feed?page=2").set("x-test-user", "user_bob");
    expect(second.status).toBe(200);
    expect(second.body.picks).toHaveLength(16);
  });
});
