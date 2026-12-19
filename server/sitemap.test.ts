/**
 * Search engines: the sitemap lists every public page, published pick and published collection
 * under the app's own address, and nothing private; robots.txt points at it.
 */
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { sitemapXml } from "./lib/sitemap.js";
import { currentSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot() {
  const ctx = await setup(currentSchema(), {
    env: { appUrl: "https://www.oburpedia.test" },
  });
  cleanup.push(ctx.fake.close);
  const ada = seedMember(ctx.fake, {
    external_user_id: "user_ada",
    username: "ada",
  });
  const pick = (
    id: string,
    status: string,
    date_updated: string | null = null,
  ) =>
    ctx.fake.schema.otts_picks.rows.push({
      id,
      member: ada.id,
      kind: "place",
      title: id,
      creator: null,
      note: null,
      link_url: null,
      image_url: null,
      images: null,
      categories: null,
      status,
      completeness: 0,
      like_count: 0,
      search_text: id,
      date_created: "2026-12-01T10:00:00Z",
      date_updated,
    });
  const collection = (slug: string, status: string) =>
    ctx.fake.schema.otts_collections.rows.push({
      id: `c-${slug}`,
      status,
      position: 1,
      slug,
      emoji: null,
      title: slug,
      title_tr: null,
      description: null,
      description_tr: null,
      q: null,
      types: "place",
      with_image: false,
      with_link: false,
      sort: "best",
      featured: false,
      date_created: "2026-12-02T00:00:00Z",
    });
  return { ...ctx, pick, collection };
}

describe("sitemap.xml", () => {
  it("lists the public pages, kinds, published collections and published picks — not drafts", async () => {
    const { app, pick, collection } = await boot();
    pick("pub-1", "published", "2026-12-15T08:30:00Z");
    pick("draft-1", "draft");
    collection("turkish-supermarkets", "published");
    collection("secret-list", "draft");

    const res = await request(app).get("/sitemap.xml").expect(200);
    expect(res.headers["content-type"]).toMatch(/application\/xml/);
    expect(res.headers["cache-control"]).toMatch(/s-maxage=3600/);
    const xml = res.text;
    expect(xml).toContain("<loc>https://www.oburpedia.test/</loc>");
    expect(xml).toContain("<loc>https://www.oburpedia.test/projects</loc>");
    expect(xml).toContain("<loc>https://www.oburpedia.test/kind/place</loc>");
    expect(xml).toContain(
      "<loc>https://www.oburpedia.test/collections/turkish-supermarkets</loc>",
    );
    expect(xml).toContain(
      "<loc>https://www.oburpedia.test/p/pub-1</loc><lastmod>2026-12-15T08:30:00.000Z</lastmod>",
    );
    expect(xml).not.toContain("draft-1");
    expect(xml).not.toContain("secret-list");
    expect(xml).not.toContain("/me<");
    expect(xml).not.toContain("/api/");
  });
});

describe("robots.txt", () => {
  it("allows crawling, keeps private paths out and points at the sitemap", async () => {
    const { app } = await boot();
    const res = await request(app).get("/robots.txt").expect(200);
    expect(res.headers["content-type"]).toMatch(/text\/plain/);
    expect(res.text).toContain("User-agent: *");
    expect(res.text).toContain("Disallow: /api/");
    expect(res.text).toContain("Disallow: /settings");
    expect(res.text).toContain(
      "Sitemap: https://www.oburpedia.test/sitemap.xml",
    );
  });
});

describe("sitemapXml", () => {
  it("escapes XML characters and drops dates it can't read", () => {
    const xml = sitemapXml("https://example.test/", [
      { path: "/collections/fish&chips", lastmod: "not a date" },
    ]);
    expect(xml).toContain(
      "<loc>https://example.test/collections/fish&amp;chips</loc>",
    );
    expect(xml).not.toContain("<lastmod>");
  });
});
