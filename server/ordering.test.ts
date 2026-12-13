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
  const current = schema.otts_picks.fields.includes("completeness");
  let n = 0;
  /** A pick created on day n (later = newer); `score` is what the app stored for it. */
  const add = (title: string, score: number, extra: Record<string, unknown> = {}) =>
    ctx.fake.schema.otts_picks.rows.push({
      id: `p${++n}`, member: ada.id, kind: "book", title, creator: null, note: null, link_url: null, image_url: null,
      ...(current ? { images: null, categories: null, my_one: null, former_my_one: null, completeness: score } : {}),
      status: "published", date_created: `2026-12-${String(10 + n).padStart(2, "0")}T00:00:00Z`, date_updated: null, ...extra,
    });
  const titles = async (path: string, user?: string) => {
    const r = request(ctx.app).get(path);
    return ((await (user ? r.set("x-test-user", user) : r)).body.picks ?? []).map((p: { title: string }) => p.title);
  };
  return { ...ctx, ada, add, titles };
}

describe("feed order: a picture and a link first, then newest", () => {
  it("puts the most complete first, newest first within each", async () => {
    const { add, titles } = await boot();
    add("Old, picture and link", 2);
    add("Old, nothing", 0);
    add("Middle, link only", 1);
    add("Newest, nothing", 0);
    add("Newer, picture and link", 2);
    const want = ["Newer, picture and link", "Old, picture and link", "Middle, link only", "Newest, nothing", "Old, nothing"];
    expect(await titles("/api/feed")).toEqual(want);
    expect(await titles("/api/feed?q=old")).toEqual(["Old, picture and link", "Old, nothing"]);
    expect(await titles("/api/members/ada")).toEqual(want);
  });

  it("leaves My picks newest first", async () => {
    const { add, titles } = await boot();
    add("Complete", 2);
    add("Bare", 0);
    expect(await titles("/api/me/picks", "user_ada")).toEqual(["Bare", "Complete"]);
  });

  it("serves newest first before the migration adds the score", async () => {
    const { add, titles } = await boot(oldSchema());
    add("Older", 0);
    add("Newer", 0);
    expect(await titles("/api/feed")).toEqual(["Newer", "Older"]);
  });
});

describe("the stored score follows the pick", () => {
  it("is set on create and recomputed when the picture or link changes — and only then", async () => {
    const { app, fake } = await boot();
    const ada = { "x-test-user": "user_ada" };
    const created = await request(app).post("/api/picks").set(ada).send({ kind: "book", title: "Dune", link_url: "https://example.com/dune" });
    expect(created.status).toBe(201);
    const row = () => fake.schema.otts_picks.rows.find((r) => r.id === created.body.id)!;
    expect(row().completeness).toBe(1);

    await request(app).patch(`/api/picks/${created.body.id}`).set(ada).send({ image_url: "https://example.com/dune.jpg" });
    expect(row().completeness).toBe(2);

    await request(app).patch(`/api/picks/${created.body.id}`).set(ada).send({ link_url: null });
    expect(row().completeness).toBe(1);

    // Editing the title leaves the score out of the update altogether.
    const from = fake.requests.length;
    await request(app).patch(`/api/picks/${created.body.id}`).set(ada).send({ title: "Dune Messiah" });
    const sent = fake.requests.slice(from).filter((r) => r.method === "PATCH").map((r) => r.body as Record<string, unknown>);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ title: "Dune Messiah" });
    expect(sent[0]).not.toHaveProperty("completeness");
  });
});
