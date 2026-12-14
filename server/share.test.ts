import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import type { MessageReader } from "./lib/anthropic.js";
import type { CoverFinder } from "./lib/covers.js";
import { SsrfError } from "./lib/security.js";
import { currentSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";
import type { LinkPreview } from "../shared/types.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

const page = (url: string): LinkPreview => ({
  url,
  title: "Past Lives (2023) - Letterboxd",
  description: "Nora and Hae Sung, two deeply connected childhood friends...",
  image: "https://img.example.com/past-lives.jpg",
  siteName: "Letterboxd",
  creator: null,
  kind: "movie",
});

async function boot(
  deps: { reader?: MessageReader | null; linkPreview?: (url: string) => Promise<LinkPreview>; coverFinder?: CoverFinder } = {},
) {
  const seen: { previews: string[]; reads: Parameters<MessageReader>[0][] } = { previews: [], reads: [] };
  const ctx = await setup(currentSchema(), {
    deps: {
      reader: deps.reader === undefined ? null : deps.reader,
      ...(deps.coverFinder ? { coverFinder: deps.coverFinder } : {}),
      linkPreview: async (url) => {
        seen.previews.push(url);
        return (deps.linkPreview ?? (async (u) => page(u)))(url);
      },
    },
  });
  cleanup.push(ctx.fake.close);
  seedMember(ctx.fake, { external_user_id: "user_freda", username: "freda" });
  const post = (body: object) => request(ctx.app).post("/api/share/draft").set("x-test-user", "user_freda").send(body);
  return { ...ctx, seen, post };
}

const WHATSAPP = "You HAVE to watch this, it wrecked me in the best way 😭 https://letterboxd.com/film/past-lives/.";

describe("POST /api/share/draft", () => {
  it("needs a signed-in member and something to read", async () => {
    const { app, post } = await boot();
    expect((await request(app).post("/api/share/draft").send({ text: WHATSAPP })).status).toBe(401);
    expect((await post({})).status).toBe(400);
    expect((await post({ text: "   " })).status).toBe(400);
    expect((await post({ text: "x".repeat(5001) })).status).toBe(400);
  });

  it("reads the link inside a forwarded message, and lets Claude name the thing", async () => {
    const reader: MessageReader = async (input) => {
      seenInput = input;
      return { kind: "movie", title: "Past Lives", creator: "Celine Song", note: "It wrecked me in the best way.", categories: ["drama", "romance", "jazz"] };
    };
    let seenInput: Parameters<MessageReader>[0] | undefined;
    const { post, seen } = await boot({ reader });
    const res = await post({ text: WHATSAPP });
    expect(res.status).toBe(200);
    // The trailing full stop is not part of the link.
    expect(seen.previews).toEqual(["https://letterboxd.com/film/past-lives/"]);
    expect(seenInput?.words).toBe("You HAVE to watch this, it wrecked me in the best way 😭");
    expect(seenInput?.preview?.title).toBe("Past Lives (2023) - Letterboxd");
    expect(res.body).toEqual({
      kind: "movie",
      title: "Past Lives",
      creator: "Celine Song",
      note: "It wrecked me in the best way.",
      link_url: "https://letterboxd.com/film/past-lives/",
      image_url: "https://img.example.com/past-lives.jpg",
      cover_source: null,
      categories: ["drama", "romance"],
      images: [],
      sources: ["page", "ai"],
    });
  });

  it("never takes an image from the model, and a shared link always wins over one it found", async () => {
    const reader: MessageReader = async () => ({
      kind: "book",
      title: "Real title",
      creator: null,
      note: null,
      link_url: "https://evil.example/phish",
      image_url: "https://evil.example/x.png",
    });
    const { post, seen } = await boot({ reader });
    const res = await post({ text: "read this https://example.org/book" });
    expect(res.body.link_url).toBe("https://example.org/book");
    expect(seen.previews).toEqual(["https://example.org/book"]);
    expect(res.body.image_url).toBe("https://img.example.com/past-lives.jpg");
  });

  it("with nothing linked, uses the page Claude found and reads it for a cover", async () => {
    const reader: MessageReader = async () => ({
      kind: "supermarket_product",
      title: "Sour Cherry Granola",
      creator: "Migros",
      note: "A crunchy granola with sour cherries.",
      categories: ["cereal"],
      image_is_item: false,
      link_url: "https://www.migros.com.tr/visneli-granola-p-1",
    });
    const { post, seen } = await boot({ reader });
    const res = await post({ text: "bu granola harika, Migros'un vişneli granolası" });
    expect(res.status).toBe(200);
    expect(seen.previews).toEqual(["https://www.migros.com.tr/visneli-granola-p-1"]);
    expect(res.body).toMatchObject({
      kind: "supermarket_product",
      title: "Sour Cherry Granola",
      link_url: "https://www.migros.com.tr/visneli-granola-p-1",
      image_url: "https://img.example.com/past-lives.jpg",
      categories: ["cereal"],
    });
    expect(res.body.sources).toContain("web");
  });

  it("ignores a found page that won't load, keeping the link and the reading", async () => {
    const reader: MessageReader = async () => ({ kind: "book", title: "Dune", creator: "Frank Herbert", note: null, categories: [], link_url: "https://openlibrary.org/works/OL893415W" });
    const { post } = await boot({ reader, linkPreview: async () => { throw new Error("403"); } });
    const res = await post({ text: "dune is a must" });
    expect(res.body).toMatchObject({ title: "Dune", link_url: "https://openlibrary.org/works/OL893415W", image_url: null });
  });

  it("skips a page picture that is the site's logo", async () => {
    const { post } = await boot({ linkPreview: async (u) => ({ ...page(u), image: "https://cdn.example.com/brand-logo-opengraph.png" }) });
    const res = await post({ text: "https://example.org/thing" });
    expect(res.body.image_url).toBeNull();
  });

  it("still drafts from the page when Claude fails or returns nonsense", async () => {
    for (const reader of [
      (async () => {
        throw new Error("overloaded");
      }) as MessageReader,
      (async () => ({ kind: "car", title: "x", creator: null, note: null })) as MessageReader,
      (async () => "not json at all") as MessageReader,
    ]) {
      const { post } = await boot({ reader });
      const res = await post({ text: WHATSAPP });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        kind: "movie",
        title: "Past Lives (2023) - Letterboxd",
        note: "You HAVE to watch this, it wrecked me in the best way 😭",
        link_url: "https://letterboxd.com/film/past-lives/",
        sources: ["page"],
      });
    }
  });

  it("works without an AI key, and with a link to a private address", async () => {
    const { post } = await boot({
      linkPreview: async () => {
        throw new SsrfError("That address isn't allowed");
      },
    });
    const res = await post({ text: "Grandma's soup place http://10.0.0.5/menu" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: null, title: null, image_url: null, note: "Grandma's soup place", sources: ["text"] });
  });

  it("uses the message itself as the title when there is no link", async () => {
    const { post, seen } = await boot();
    const res = await post({ text: "Migros oat granola with sour cherries\nbest breakfast ever" });
    expect(seen.previews).toEqual([]);
    expect(res.body).toMatchObject({ title: "Migros oat granola with sour cherries", link_url: null, sources: ["text"] });
  });

  it("prefers the url a share sheet sends over links in the text", async () => {
    const { post, seen } = await boot();
    await post({ url: "https://www.instagram.com/p/abc/", text: "see https://other.example/x" });
    expect(seen.previews).toEqual(["https://www.instagram.com/p/abc/"]);
  });
});

describe("POST /api/share/draft with an image", () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
  const uploadAs = (app: Parameters<typeof request>[0], user: string) =>
    request(app).post("/api/uploads").set("x-test-user", user).set("content-type", "image/png").send(PNG);

  it("shows the member's own image to the reader, and keeps a photo of the thing as the cover", async () => {
    let seen: Parameters<MessageReader>[0] | undefined;
    const reader: MessageReader = async (input) => {
      seen = input;
      return { kind: "supermarket_product", title: "Sour cherry granola", creator: "Migros", note: null, categories: ["cereal"], image_is_item: true };
    };
    const { app, post, fake } = await boot({ reader });
    const id = (await uploadAs(app, "user_freda")).body.id;
    const res = await post({ image: id, kind: "supermarket_product" });
    expect(res.status).toBe(200);
    expect(seen?.image?.mediaType).toBe("image/png");
    expect(Buffer.from(seen!.image!.data, "base64").subarray(0, 8)).toEqual(PNG.subarray(0, 8));
    expect(seen?.kindHint).toBe("supermarket_product");
    expect(res.body).toMatchObject({ kind: "supermarket_product", title: "Sour cherry granola", categories: ["cereal"], images: [id] });
    expect(fake.files.has(id)).toBe(true);
  });

  it("deletes a screenshot once it has been read, instead of using it as a cover", async () => {
    const reader: MessageReader = async () => ({ kind: "place", title: "Çiya Sofrası", creator: "Kadıköy", note: null, categories: [], image_is_item: false });
    const { app, post, fake } = await boot({ reader });
    const id = (await uploadAs(app, "user_freda")).body.id;
    const res = await post({ image: id });
    expect(res.body).toMatchObject({ title: "Çiya Sofrası", images: [] });
    expect(fake.files.has(id)).toBe(false);
  });

  it("refuses someone else's image before any model call", async () => {
    let called = false;
    const { app, post, fake } = await boot({ reader: async () => ((called = true), null) });
    seedMember(fake, { external_user_id: "user_eve", username: "eve" });
    const theirs = (await uploadAs(app, "user_eve")).body.id;
    const res = await post({ image: theirs });
    expect(res.status).toBe(400);
    expect(called).toBe(false);
    expect(fake.files.has(theirs)).toBe(true);
  });

  it("uses the section the member started from when the reader can't name a kind", async () => {
    const { post } = await boot();
    const res = await post({ text: "this one is wonderful", kind: "podcast" });
    expect(res.body).toMatchObject({ kind: "podcast" });
  });
});

describe("catalogue covers", () => {
  const POSTER = "https://upload.wikimedia.org/wikipedia/en/d/da/Past_Lives_film_poster.png";
  const finder = () => {
    const asked: Parameters<CoverFinder>[0][] = [];
    const find: CoverFinder = async (q) => {
      asked.push(q);
      return { image_url: POSTER, source: "wikipedia" };
    };
    return { find, asked };
  };
  const reader: MessageReader = async () => ({ kind: "movie", title: "Past Lives", creator: "Celine Song", note: "", categories: [] });

  it("a draft with no picture of its own gets a catalogue cover for what Claude read", async () => {
    const { find, asked } = finder();
    const { post } = await boot({ reader, coverFinder: find });
    const res = await post({ text: "watch Past Lives tonight" });
    expect(res.status).toBe(200);
    expect(asked).toEqual([{ kind: "movie", title: "Past Lives", creator: "Celine Song" }]);
    expect(res.body).toMatchObject({ image_url: POSTER, cover_source: "wikipedia" });
    expect(res.body.sources).toContain("catalog");
  });

  it("the link's own picture wins: no lookup", async () => {
    const { find, asked } = finder();
    const { post } = await boot({ reader, coverFinder: find });
    const res = await post({ text: WHATSAPP });
    expect(res.body).toMatchObject({ image_url: "https://img.example.com/past-lives.jpg", cover_source: null });
    expect(asked).toEqual([]);
  });

  it("a failing lookup still leaves a draft, just without a cover", async () => {
    const { post } = await boot({
      reader,
      coverFinder: async () => {
        throw new Error("catalogue down");
      },
    });
    const res = await post({ text: "watch Past Lives tonight" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Past Lives", image_url: null, cover_source: null });
  });

  it("POST /api/covers/find: members only, validated, and null when nothing matches", async () => {
    const { app } = await boot({ coverFinder: async (q) => (q.title === "Past Lives" ? { image_url: POSTER, source: "wikipedia" } : null) });
    const find = (body: object) => request(app).post("/api/covers/find").set("x-test-user", "user_freda").send(body);
    expect((await request(app).post("/api/covers/find").send({ kind: "movie", title: "Past Lives" })).status).toBe(401);
    expect((await find({ kind: "movie", title: "" })).status).toBe(400);
    expect((await find({ kind: "activity", title: "Walk" })).status).toBe(400);
    expect((await find({ kind: "movie", title: "Past Lives" })).body).toEqual({ cover: { image_url: POSTER, source: "wikipedia" } });
    expect((await find({ kind: "movie", title: "Nothing" })).body).toEqual({ cover: null });
  });
});
