import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import type { MessageReader } from "./lib/anthropic.js";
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

async function boot(deps: { reader?: MessageReader | null; linkPreview?: (url: string) => Promise<LinkPreview> } = {}) {
  const seen: { previews: string[]; reads: Parameters<MessageReader>[0][] } = { previews: [], reads: [] };
  const ctx = await setup(currentSchema(), {
    deps: {
      reader: deps.reader === undefined ? null : deps.reader,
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
      categories: ["drama", "romance"],
      sources: ["page", "ai"],
    });
  });

  it("never takes a link or an image from the model", async () => {
    const reader: MessageReader = async () => ({
      kind: "book",
      title: "Real title",
      creator: null,
      note: null,
      link_url: "https://evil.example/phish",
      image_url: "https://evil.example/x.png",
    });
    const { post } = await boot({ reader });
    const res = await post({ text: "read this https://example.org/book" });
    expect(res.body.link_url).toBe("https://example.org/book");
    expect(res.body.image_url).toBe("https://img.example.com/past-lives.jpg");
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
