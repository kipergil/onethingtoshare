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
  const add = (kind: string, title: string, extra: Record<string, unknown> = {}) =>
    ctx.fake.schema.otts_picks.rows.push({
      id: `p${++n}`, member: ada.id, kind, title, creator: null, note: null, link_url: null, image_url: null,
      ...(schema.otts_picks.fields.includes("images") ? { images: null, categories: null, my_one: null, former_my_one: null } : {}),
      status: "published", date_created: `2026-12-${String(10 + n).padStart(2, "0")}T00:00:00Z`, date_updated: null, ...extra,
    });
  const search = async (query: string) => ((await request(ctx.app).get(`/api/feed?${query}`)).body.picks ?? []).map((p: { title: string }) => p.title).sort();
  return { ...ctx, add, search };
}

describe("search (GET /api/feed with q / img / link)", () => {
  it("finds every word in the title, maker or note, ignoring case", async () => {
    const { add, search } = await boot();
    add("supermarket_product", "Toasted Granola", { creator: "Lizi's" });
    add("supermarket_product", "Oat Bars", { note: "Like granola but chewy" });
    add("recipe", "Lentil Soup", { creator: "Granola Kitchen" });
    add("book", "Dune");
    expect(await search("q=granola")).toEqual(["Lentil Soup", "Oat Bars", "Toasted Granola"]);
    expect(await search("q=GRANOLA+lizi")).toEqual(["Toasted Granola"]);
  });

  it("keeps only picks with a picture — a link picture or an uploaded photo", async () => {
    const { add, search } = await boot();
    add("book", "Link picture", { image_url: "https://img.example.com/a.jpg" });
    add("book", "Uploaded photo", { images: ["11111111-1111-4111-8111-111111111111"] });
    add("book", "No picture");
    add("supermarket_product", "Only a store logo", { image_url: "https://onethingtoshare.vercel.app/store-logos/lidl.png" });
    add("supermarket_product", "Logo plus a photo", { image_url: "https://onethingtoshare.vercel.app/store-logos/lidl.png", images: ["22222222-2222-4222-8222-222222222222"] });
    expect(await search("img=1")).toEqual(["Link picture", "Logo plus a photo", "Uploaded photo"]);
  });

  it("keeps only picks with a link", async () => {
    const { add, search } = await boot();
    add("book", "Linked", { link_url: "https://example.com" });
    add("book", "Unlinked");
    expect(await search("link=1")).toEqual(["Linked"]);
  });

  it("combines words, types and tags, flags and top picks", async () => {
    const { add, search } = await boot();
    add("book", "Fiction granola", { categories: "fiction", link_url: "https://e.com", image_url: "https://i.com/a.jpg", my_one: "*" });
    add("book", "Fiction granola, no link", { categories: "fiction", image_url: "https://i.com/a.jpg", my_one: "*" });
    add("book", "Poetry granola", { categories: "poetry", link_url: "https://e.com", image_url: "https://i.com/a.jpg", my_one: "*" });
    add("movie", "Granola the film", { link_url: "https://e.com", image_url: "https://i.com/a.jpg", my_one: "*" });
    add("book", "Fiction granola, not a top pick", { categories: "fiction", link_url: "https://e.com", image_url: "https://i.com/a.jpg" });
    expect(await search("q=granola&show=book:fiction&img=1&link=1&top=1")).toEqual(["Fiction granola"]);
  });

  it("works on the schema from before uploaded photos existed", async () => {
    const { add, search } = await boot(oldSchema());
    add("book", "Old with picture", { image_url: "https://img.example.com/a.jpg" });
    add("book", "Old without");
    add("supermarket_product", "Old with a store logo", { image_url: "https://onethingtoshare.vercel.app/store-logos/tesco.png" });
    expect(await search("img=1")).toEqual(["Old with picture"]);
  });

  it("says how many match in all on the first page, counting the same filters", async () => {
    const { app, add } = await boot();
    for (let i = 0; i < 30; i++) add("book", `Granola ${i}`, i % 2 ? { link_url: "https://e.com" } : {});
    add("book", "Draft granola", { status: "draft" });
    add("movie", "Unrelated");
    const member = (path: string) => request(app).get(path).set("x-test-user", "user_reader");
    const first = (await member("/api/feed?q=granola")).body;
    expect(first.total).toBe(30);
    expect(first.picks).toHaveLength(24);
    expect((await request(app).get("/api/feed?q=granola&link=1")).body.total).toBe(15);
    expect((await request(app).get("/api/feed?kind=movie")).body.total).toBe(1);
    expect((await member("/api/feed?q=granola&page=2")).body.total).toBeUndefined();
  });

  it("counts on the schema from before tags and photos existed without failing", async () => {
    const { app, add } = await boot(oldSchema());
    add("book", "Old with picture", { image_url: "https://img.example.com/a.jpg" });
    add("book", "Old without");
    expect((await request(app).get("/api/feed?img=1")).body.total).toBe(1);
    const tagged = await request(app).get("/api/feed?kind=book&category=fiction");
    expect(tagged.status).toBe(200);
    expect(tagged.body.total).toBe(0);
  });

  it("refuses an overlong search", async () => {
    const { app } = await boot();
    expect((await request(app).get(`/api/feed?q=${"a".repeat(81)}`)).status).toBe(400);
  });
});
