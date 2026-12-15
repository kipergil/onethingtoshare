/**
 * Collections (Seçkiler): everyone sees what a collection is; only members see its picks;
 * drafts and unusable rows stay hidden; and the app keeps serving before the migration.
 */
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { SEED_COLLECTIONS, seedProblems } from "../directus/src/seeds/collections.js";
import { searchOf } from "./services/collections.js";
import { currentSchema, oldSchema, type FakeSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

let n = 0;
async function boot(schema: FakeSchema = currentSchema()) {
  const ctx = await setup(schema);
  cleanup.push(ctx.fake.close);
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  const pick = (kind: string, title: string, o: { categories?: string; image_url?: string | null; status?: string; note?: string; like_count?: number } = {}) => {
    const id = `p${++n}`;
    ctx.fake.schema.otts_picks.rows.push({
      id,
      member: ada.id,
      kind,
      title,
      creator: null,
      note: o.note ?? null,
      link_url: null,
      image_url: o.image_url ?? null,
      images: null, // no photos is stored as null (services/payload.ts)
      categories: o.categories ?? null,
      status: o.status ?? "published",
      completeness: o.image_url ? 1 : 0,
      like_count: o.like_count ?? 0,
      search_text: `${title} ${o.note ?? ""}`.toLowerCase(),
      date_created: `2026-12-${String(10 + (n % 15)).padStart(2, "0")}T00:00:00Z`,
      date_updated: null,
    });
    return id;
  };
  const collection = (row: Record<string, unknown>) =>
    ctx.fake.schema.otts_collections?.rows.push({
      id: `c${++n}`,
      status: "published",
      position: 10,
      emoji: null,
      title_tr: null,
      description: null,
      description_tr: null,
      q: null,
      types: null,
      with_image: false,
      with_link: false,
      sort: "best",
      featured: false,
      ...row,
    });
  return { ...ctx, pick, collection };
}

const as = (user: string) => ({ "x-test-user": user });

describe("collections", () => {
  it("shows every visitor the summary — count, types, covers — but not the picks' text", async () => {
    const { app, pick, collection } = await boot();
    pick("place", "Öz Taş Fırın", { categories: "bakery", image_url: "https://img.example/oz.jpg" });
    pick("place", "Corner Bakery", { categories: "bakery" });
    pick("place", "Kebab House", { categories: "restaurant" });
    collection({ slug: "bakeries", title: "Bakeries", title_tr: "Fırınlar", types: "place:bakery" });

    const index = await request(app).get("/api/collections");
    expect(index.status).toBe(200);
    expect(index.body.collections).toHaveLength(1);
    const [c] = index.body.collections;
    expect(c).toMatchObject({ slug: "bakeries", title: "Bakeries", title_tr: "Fırınlar", count: 2, kinds: ["place"], search: { show: "place:bakery" } });
    // The list shows emoji, so it skips the picture query; the collection's own page has the covers.
    expect(c.covers).toEqual([]);
    expect(JSON.stringify(index.body)).not.toContain("Corner Bakery");

    const detail = await request(app).get("/api/collections/bakeries");
    expect(detail.status).toBe(200);
    expect(detail.body.byKind).toEqual([{ kind: "place", count: 2 }]);
    expect(detail.body.collection).toMatchObject({ count: 2, kinds: ["place"] });
    expect(detail.body.collection.covers).toEqual([{ kind: "place", image_url: "https://img.example/oz.jpg", images: [] }]);
    expect(JSON.stringify(detail.body)).not.toContain("Corner Bakery");
  });

  it("lets only signed-in members open a collection's picks", async () => {
    const { app, pick, collection } = await boot();
    pick("place", "Corner Bakery", { categories: "bakery" });
    collection({ slug: "bakeries", title: "Bakeries", types: "place:bakery" });

    expect((await request(app).get("/api/collections/bakeries/picks")).status).toBe(401);
    const res = await request(app).get("/api/collections/bakeries/picks").set(as("user_bob"));
    expect(res.status).toBe(200);
    expect(res.body.picks.map((p: { title: string }) => p.title)).toEqual(["Corner Bakery"]);
    expect(res.headers["cache-control"]).toContain("no-store");
  });

  it("finds picks by the collection's words, types, flags and sort — the same as the feed", async () => {
    const { app, pick, collection } = await boot();
    pick("recipe", "Menemen", { note: "kahvalti classic", like_count: 1 });
    pick("supermarket_product", "Kaymak", { note: "for kahvalti", like_count: 5, image_url: "https://img.example/k.jpg" });
    pick("recipe", "Lentil soup", { note: "dinner" });
    pick("recipe", "Simit", { note: "kahvalti", status: "draft" });
    collection({ slug: "kahvalti", title: "Breakfast", q: "kahvalti", sort: "most_liked" });
    collection({ slug: "kahvalti-pictured", title: "Breakfast with photos", q: "kahvalti", with_image: true, position: 20 });

    const list = await request(app).get("/api/collections/kahvalti/picks").set(as("user_bob"));
    expect(list.body.picks.map((p: { title: string }) => p.title)).toEqual(["Kaymak", "Menemen"]);
    expect(list.body.total).toBe(2);
    const pictured = await request(app).get("/api/collections/kahvalti-pictured/picks").set(as("user_bob"));
    expect(pictured.body.picks.map((p: { title: string }) => p.title)).toEqual(["Kaymak"]);
    const detail = await request(app).get("/api/collections/kahvalti");
    expect(detail.body.byKind).toEqual(
      expect.arrayContaining([
        { kind: "recipe", count: 1 },
        { kind: "supermarket_product", count: 1 },
      ]),
    );
  });

  it("lets a member look further inside a collection — words, tags, order — but never past it", async () => {
    const { app, pick, collection } = await boot();
    pick("place", "Öz Taş Fırın", { categories: "bakery", note: "simit", like_count: 1 });
    pick("place", "Mackie Mayor", { categories: "market", note: "simit stall", like_count: 9 });
    pick("place", "Corner Cafe", { categories: "cafe", note: "simit" });
    pick("recipe", "Simit at home", { categories: "baking", note: "simit" });
    collection({ slug: "shops", title: "Shops", types: "place:bakery,place:market" });
    const titles = async (query: string) =>
      (await request(app).get(`/api/collections/shops/picks?${query}`).set(as("user_bob"))).body.picks.map((p: { title: string }) => p.title);

    expect(await titles("sort=most_liked")).toEqual(["Mackie Mayor", "Öz Taş Fırın"]);
    expect(await titles("types=place:bakery")).toEqual(["Öz Taş Fırın"]);
    expect(await titles("q=stall")).toEqual(["Mackie Mayor"]);
    // Outside the collection: a tag it doesn't hold, another type.
    expect(await titles("types=place:cafe")).toEqual([]);
    expect(await titles("types=recipe")).toEqual([]);
    expect((await request(app).get("/api/collections/shops/picks?types=place:cafe").set(as("user_bob"))).body.total).toBe(0);
    expect((await request(app).get("/api/collections/shops/picks?sort=bogus").set(as("user_bob"))).status).toBe(400);
  });

  it("hides drafts, empty collections and rows that would show the whole feed", async () => {
    const { app, pick, collection } = await boot();
    pick("book", "Bitter");
    collection({ slug: "books", title: "Books", types: "book", position: 30 });
    collection({ slug: "draft-books", title: "Draft", types: "book", status: "draft" });
    collection({ slug: "films", title: "Films", types: "movie" }); // nothing in it yet
    collection({ slug: "everything", title: "Everything", types: "nonsense,book:not_a_tag" });
    collection({ slug: "Bad Slug", title: "Bad", types: "book" });

    const index = await request(app).get("/api/collections");
    expect(index.body.collections.map((c: { slug: string }) => c.slug)).toEqual(["books"]);
    expect((await request(app).get("/api/collections/draft-books")).status).toBe(404);
    expect((await request(app).get("/api/collections/everything")).status).toBe(404);
    expect((await request(app).get("/api/collections/draft-books/picks").set(as("user_bob"))).status).toBe(404);
    // An empty collection can still be opened by its address.
    expect((await request(app).get("/api/collections/films")).body.collection.count).toBe(0);
  });

  it("keeps serving before the migration adds otts_collections", async () => {
    const { app } = await boot(oldSchema());
    const index = await request(app).get("/api/collections");
    expect(index.status).toBe(200);
    expect(index.body).toEqual({ collections: [] });
    expect((await request(app).get("/api/collections/anything")).status).toBe(404);
  });
});

describe("searchOf", () => {
  it("keeps known types and tags, drops unknown ones, and refuses a search for nothing", () => {
    const base = { slug: "x", q: null, with_image: null, with_link: null, sort: null };
    expect(searchOf({ ...base, types: "place:bakery, recipe ,movie:nope,zzz" })).toEqual({ show: "place:bakery,recipe" });
    expect(searchOf({ ...base, types: "zzz" })).toBeNull();
    expect(searchOf({ ...base, types: null, q: "  " })).toBeNull();
    expect(searchOf({ ...base, types: null, q: "lidl", sort: "most_liked", with_image: true })).toEqual({ q: "lidl", sort: "most_liked", img: true });
    expect(searchOf({ ...base, types: "book", sort: "bogus" })).toEqual({ show: "book" });
    expect(searchOf({ ...base, slug: "../x", types: "book" })).toBeNull();
  });

  it("the seeded collections are all valid searches", () => {
    expect(seedProblems()).toEqual([]);
    for (const s of SEED_COLLECTIONS) {
      expect(searchOf({ slug: s.slug, q: s.q ?? null, types: s.types ?? null, with_image: s.with_image ?? null, with_link: null, sort: s.sort ?? null }), s.slug).not.toBeNull();
    }
  });
});
