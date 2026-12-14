/**
 * Similar picks under an item: same kind first, then more shared tags, then the same maker;
 * never the pick itself or a draft, at most five.
 */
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
  const pick = (id: string, o: { kind?: string; categories?: string; creator?: string; status?: string } = {}) =>
    ctx.fake.schema.otts_picks.rows.push({
      id, member: ada.id, kind: o.kind ?? "book", title: `T ${id}`, creator: o.creator ?? null, note: null, link_url: null,
      image_url: null, images: null, categories: o.categories ?? null, completeness: 0, status: o.status ?? "published",
      // Later ids are newer, so plain "newest" order would put them first.
      date_created: new Date(Date.UTC(2026, 0, 1, 0, n++)).toISOString(), date_updated: null,
    });
  return { ...ctx, pick };
}

const ids = (body: { picks: Array<{ id: string }> }) => body.picks.map((p) => p.id);

describe("similar picks", () => {
  it("ranks shared tags first, then the same maker, and leaves out itself, drafts and other kinds' extras", async () => {
    const { app, pick } = await boot();
    pick("me", { categories: "fiction,crime", creator: "Patricia Highsmith" });
    pick("both-tags", { categories: "crime,fiction" });
    pick("one-tag", { categories: "crime" });
    pick("same-author", { creator: "patricia highsmith " });
    pick("plain");
    pick("draft-tags", { categories: "crime,fiction", status: "draft" });
    pick("film", { kind: "movie", categories: "crime" });
    const res = await request(app).get("/api/picks/me/similar");
    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual(["both-tags", "one-tag", "same-author", "plain"]);
  });

  it("shows at most five", async () => {
    const { app, pick } = await boot();
    pick("me", { categories: "crime" });
    for (let i = 0; i < 8; i++) pick(`b${i}`, { categories: "crime" });
    const res = await request(app).get("/api/picks/me/similar");
    expect(res.body.picks).toHaveLength(5);
    expect(ids(res.body)).not.toContain("me");
  });

  it("is hidden for a draft the viewer can't see", async () => {
    const { app, pick } = await boot();
    pick("secret", { status: "draft" });
    expect((await request(app).get("/api/picks/secret/similar")).status).toBe(404);
  });
});
