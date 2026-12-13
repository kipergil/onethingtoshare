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
  const bob = seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  let n = 0;
  const add = (member: { id: string }, kind: string, title: string, categories: string[], extra: Record<string, unknown> = {}) => {
    const id = `p${++n}`;
    ctx.fake.schema.otts_picks.rows.push({
      id, member: member.id, kind, title, creator: null, note: null, link_url: null, image_url: null, images: null,
      categories: categories.join(",") || null, ...(schema.otts_picks.fields.includes("my_one") ? { my_one: null, former_my_one: null } : {}),
      status: "published", date_created: `2026-12-${String(10 + n).padStart(2, "0")}T00:00:00Z`, date_updated: null, ...extra,
    });
    return id;
  };
  const row = (id: string) => ctx.fake.schema.otts_picks.rows.find((r) => r.id === id)!;
  const csv = (v: unknown) => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : []);
  const mark = (id: string, slots: string[], user = "user_ada") => request(ctx.app).put(`/api/picks/${id}/my-one`).set("x-test-user", user).send({ slots });
  return { ...ctx, ada, bob, add, row, csv, mark };
}

describe("PUT /api/picks/:id/my-one", () => {
  it("marks a pick as its member's one, overall or for its tags", async () => {
    const { ada, add, mark } = await boot();
    const pastLives = add(ada, "movie", "Past Lives", ["drama", "romance"]);
    const res = await mark(pastLives, ["drama", "*"]);
    expect(res.status).toBe(200);
    expect(res.body.pick.my_one).toEqual(["*", "drama"]);
    expect(res.body.replaced).toEqual([]);
  });

  it("a new one takes the slot; the old one keeps it as 'previously'. Other kinds and members are untouched", async () => {
    const { ada, bob, add, row, csv, mark } = await boot();
    const old = add(ada, "movie", "Aftersun", ["drama"], { my_one: "drama,*" });
    const series = add(ada, "series", "The Bear", ["drama"], { my_one: "drama" });
    const bobs = add(bob, "movie", "Bob's drama", ["drama"], { my_one: "drama" });
    const next = add(ada, "movie", "Past Lives", ["drama"]);
    const res = await mark(next, ["drama"]);
    expect(res.body.replaced).toEqual([{ id: old, title: "Aftersun", slots: ["drama"] }]);
    expect(csv(row(old).my_one)).toEqual(["*"]);
    expect(csv(row(old).former_my_one)).toEqual(["drama"]);
    expect(csv(row(series).my_one)).toEqual(["drama"]);
    expect(csv(row(bobs).my_one)).toEqual(["drama"]);
    expect(csv(row(next).my_one)).toEqual(["drama"]);
  });

  it("only the owner, only published picks, only the pick's own tags", async () => {
    const { ada, add, mark, app } = await boot();
    const pick = add(ada, "movie", "Past Lives", ["drama"]);
    const draft = add(ada, "movie", "Draft", ["drama"], { status: "draft" });
    expect((await request(app).put(`/api/picks/${pick}/my-one`).send({ slots: ["*"] })).status).toBe(401);
    expect((await mark(pick, ["*"], "user_bob")).status).toBe(403);
    expect((await mark(draft, ["*"])).status).toBe(400);
    expect((await mark(pick, ["romance"])).status).toBe(400);
    expect((await mark(pick, ["pantry"])).status).toBe(400);
  });

  it("before the migration it says so instead of saving nothing", async () => {
    const t = await boot(oldSchema());
    const pick = t.add(t.ada, "movie", "Past Lives", []);
    expect((await t.mark(pick, ["*"])).status).toBe(503);
  });
});

describe("'my one' follows the pick", () => {
  it("dropping a tag drops its slot; a draft gives up its slots but keeps its history; a new kind starts afresh", async () => {
    const { ada, add, row, csv, app } = await boot();
    const patch = (id: string, body: object) => request(app).patch(`/api/picks/${id}`).set("x-test-user", "user_ada").send(body);
    const a = add(ada, "movie", "A", ["drama", "romance"], { my_one: "drama,romance,*", former_my_one: "comedy" });
    await patch(a, { categories: ["drama", "comedy"] });
    expect(csv(row(a).my_one)).toEqual(["drama", "*"]);
    await patch(a, { status: "draft" });
    expect(csv(row(a).my_one)).toEqual([]);
    expect(csv(row(a).former_my_one)).toEqual(["comedy"]);
    await patch(a, { kind: "series" });
    expect(csv(row(a).former_my_one)).toEqual([]);
  });

  it("the feed can show only picks that are someone's one", async () => {
    const { ada, add, app } = await boot();
    add(ada, "movie", "Mine", ["drama"], { my_one: "drama" });
    add(ada, "movie", "Not", ["drama"]);
    add(ada, "book", "Was", [], { my_one: "", former_my_one: "*" });
    const res = await request(app).get("/api/feed").query({ top: "1" });
    expect(res.body.picks.map((p: { title: string }) => p.title)).toEqual(["Mine"]);
    expect((await request(app).get("/api/feed")).body.picks).toHaveLength(3);
  });
});
