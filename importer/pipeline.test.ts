import { strToU8 } from "fflate";
import type { ChatMessage, Cursor } from "./chat.js";
import { cursorAfter } from "./chat.js";
import { enrich, searchLink, type EnrichDeps } from "./enrich.js";
import { checkItem, chunkMessages, isWorthPosting, itemKey, mergeFound, type Found } from "./extract.js";
import { importExport } from "./pipeline.js";
import type { ImportStore, RunRecord } from "./store.js";

// Invented chats only.
const msg = (at: string, sender: string, text: string): ChatMessage => ({ at, sender, text });
const found = (over: Partial<Found> = {}): Found => ({
  kind: "supermarket_product",
  title: "Sample Granola",
  creator: "Brand",
  categories: ["cereal"],
  link: null,
  note: "Crunchy.",
  strength: 2,
  mentions: 1,
  ...over,
});

describe("checkItem", () => {
  const ids = new Map([[3, msg("2026-03-01T10:00:00", "M1", "love it https://shop.example/granola")]]);

  it("keeps a link only when one of the item's own messages contains it exactly", () => {
    expect(checkItem({ kind: "supermarket_product", title: "Gr", creator: null, categories: [], link: "https://shop.example/granola", note: "", strength: 2, ids: [3] }, ids)?.link).toBe(
      "https://shop.example/granola",
    );
    expect(checkItem({ kind: "supermarket_product", title: "Gr", creator: null, categories: [], link: "https://shop.example/other", note: "", strength: 2, ids: [3] }, ids)?.link).toBeNull();
  });

  it("drops unknown kinds and items with no message of this chunk behind them", () => {
    expect(checkItem({ kind: "activity", title: "Walk", ids: [3] }, ids)).toBeNull();
    expect(checkItem({ kind: "book", title: "Book", ids: [99] }, ids)).toBeNull();
  });

  it("keeps only the kind's own categories", () => {
    expect(checkItem({ kind: "supermarket_product", title: "Gr", categories: ["cereal", "drama"], ids: [3] }, ids)?.categories).toEqual(["cereal"]);
  });
});

describe("chunkMessages", () => {
  it("marks earlier messages as context, never as messages to extract from", () => {
    const [chunk] = chunkMessages([msg("2026-03-02T10:00:00", "M1", "new")], [msg("2026-03-01T10:00:00", "M2", "old")]);
    expect(chunk.text).toMatch(/EARLIER CONTEXT[\s\S]*old[\s\S]*MESSAGES:\n#1 .*new/);
    expect([...chunk.ids.keys()]).toEqual([1]);
  });
});

describe("mergeFound", () => {
  it("adds up mentions of the same item across chunks and keeps the strongest reading", () => {
    const out = mergeFound([found({ strength: 1, note: "weak" }), found({ title: "sample granola", strength: 3, note: "strong" })]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ mentions: 2, strength: 3, note: "strong" });
  });

  it("treats the same link as the same item", () => {
    expect(mergeFound([found({ link: "https://x.example/a" }), found({ title: "Other name", link: "https://x.example/a" })])).toHaveLength(1);
  });

  it("is worth posting only when clear or repeated", () => {
    expect(isWorthPosting(found({ strength: 1, mentions: 1 }))).toBe(false);
    expect(isWorthPosting(found({ strength: 1, mentions: 2 }))).toBe(true);
    expect(isWorthPosting(found({ strength: 2 }))).toBe(true);
  });
});

describe("enrich", () => {
  const deps = (over: Partial<EnrichDeps> = {}): EnrichDeps => ({
    preview: async (url) => ({ url, title: null, description: null, image: "https://img.example/p.jpg", siteName: null, creator: null, kind: null }),
    findPage: async () => "https://found.example/page",
    findCover: async () => ({ image_url: "https://cat.example/c.jpg", source: "open_food_facts" }),
    ...over,
  });

  it("keeps the shared link and takes its page's picture", async () => {
    const out = await enrich(found({ link: "https://shared.example/x" }), deps({ findPage: async () => { throw new Error("should not search"); } }));
    expect(out).toMatchObject({ link: "https://shared.example/x", link_source: "chat", image_url: "https://img.example/p.jpg" });
  });

  it("skips a page picture that looks like a logo and asks the catalogues", async () => {
    const out = await enrich(found({ link: "https://shared.example/x" }), deps({ preview: async (url) => ({ url, title: null, description: null, image: "https://shared.example/logo.png", siteName: null, creator: null, kind: null }) }));
    expect(out.image_url).toBe("https://cat.example/c.jpg");
  });

  it("searches the web without a link, and falls back to a search link", async () => {
    expect((await enrich(found(), deps())).link).toBe("https://found.example/page");
    const none = await enrich(found(), deps({ findPage: async () => null, preview: async () => null, findCover: async () => null }));
    expect(none).toMatchObject({ link: searchLink(found()), link_source: "search", image_url: null });
  });

  it("gives places a Maps search, never a web search", async () => {
    let searched = 0;
    const out = await enrich(found({ kind: "place", title: "Sample Café", creator: "Hackney, London", categories: [] }), deps({ findPage: async () => (searched++, "https://found.example/page") }));
    expect(searched).toBe(0);
    expect(out.link).toBe("https://www.google.com/maps/search/?api=1&query=Sample%20Caf%C3%A9%20Hackney%2C%20London");
  });
});

describe("importExport", () => {
  const CHAT = [
    "[01/03/2026, 10:00:00] Ayla Test: old message, Sample Granola is great",
    "[08/03/2026, 10:00:00] Bora Test: try Fresh Bread https://bakery.example/loaf",
    "[08/03/2026, 10:05:00] Cem Test: and Sample Granola!",
  ].join("\n");

  function fakeStore(cursor: Cursor | null, existingTitles: string[] = []) {
    const created: Array<Record<string, unknown>> = [];
    const runs: RunRecord[] = [];
    const store: ImportStore = {
      cursor: async () => cursor,
      existing: async () => ({ keys: new Set(existingTitles.map((t) => itemKey({ kind: "supermarket_product", title: t }))), links: new Set() }),
      memberId: async () => "member-1",
      createPick: async (_m, input) => void created.push({ ...input }),
      recordRun: async (r) => void runs.push(r),
    };
    return { store, created, runs };
  }
  const enrichDeps: EnrichDeps = { preview: async () => null, findPage: async () => null, findCover: async () => null };
  const cursor = cursorAfter([{ at: "2026-03-01T10:00:00", sender: "M1", text: "old message, Sample Granola is great" }], null);

  it("reads only new messages, skips what the app has, and posts the rest", async () => {
    const seen: string[] = [];
    const read = async (text: string) => {
      seen.push(text);
      return [
        { kind: "supermarket_product", title: "Sample Granola", creator: null, categories: [], link: null, note: "Great.", strength: 2, ids: [2] },
        { kind: "supermarket_product", title: "Fresh Bread", creator: null, categories: [], link: "https://bakery.example/loaf", note: "Fresh.", strength: 2, ids: [1] },
        { kind: "supermarket_product", title: "Passing Thing", creator: null, categories: [], link: null, note: "", strength: 1, ids: [2] },
      ];
    };
    const { store, created } = fakeStore(cursor, ["Sample Granola"]);
    const { run, writeErrors } = await importExport(strToU8(CHAT), { source: "test", memberExternalId: "import:test" }, { store, read, enrich: enrichDeps });

    expect(seen.join("")).toMatch(/EARLIER CONTEXT[\s\S]*old message[\s\S]*MESSAGES:/);
    expect(seen.join("")).not.toMatch(/Ayla|Bora|Cem/);
    expect(created.map((c) => c.title)).toEqual(["Fresh Bread"]);
    expect(created[0]).toMatchObject({ status: "published", link_url: "https://bakery.example/loaf" });
    expect(run).toMatchObject({ messages: 2, found: 3, existing: 1, weak: 1, published: 1, failed: 0, last_message_at: "2026-03-08T10:05:00" });
    expect(writeErrors).toBe(0);
  });

  it("reads nothing when there is nothing new", async () => {
    const latest = cursorAfter([{ at: "2026-03-08T10:05:00", sender: "M1", text: "and Sample Granola!" }], null);
    const read = async () => { throw new Error("should not be called"); };
    const { run } = await importExport(strToU8(CHAT), { source: "test", memberExternalId: "import:test" }, { store: fakeStore(latest).store, read, enrich: enrichDeps });
    expect(run.messages).toBe(0);
  });

  it("refuses to read the whole history without a saved cursor", async () => {
    await expect(importExport(strToU8(CHAT), { source: "test", memberExternalId: "import:test" }, { store: fakeStore(null).store, read: async () => [], enrich: enrichDeps })).rejects.toThrow(/No saved cursor/);
  });

  it("reports refused creates so the caller keeps the file", async () => {
    const { store } = fakeStore(cursor);
    store.createPick = async () => { throw new Error("refused"); };
    const read = async () => [{ kind: "book", title: "Some Book", creator: null, categories: [], link: null, note: "", strength: 3, ids: [1] }];
    const { run, writeErrors } = await importExport(strToU8(CHAT), { source: "test", memberExternalId: "import:test" }, { store, read, enrich: enrichDeps });
    expect(writeErrors).toBe(1);
    expect(run.failed).toBe(1);
  });
});
