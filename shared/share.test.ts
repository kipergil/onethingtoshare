import { describe, expect, it } from "vitest";
import { buildShareDraft, cleanReading, draftNeedsCover, findLinks, looksLikeLogo, messageWords, pickShareLink, shareParamsFromSearch, verifiedLink } from "./share.js";

describe("findLinks", () => {
  it("finds links in chat text without their trailing punctuation", () => {
    expect(findLinks("watch (https://a.example/x?y=1). also www.b.example/z!")).toEqual([
      "https://a.example/x?y=1",
      "https://www.b.example/z",
    ]);
  });
  it("ignores duplicates and things that are not web links", () => {
    expect(findLinks("https://a.example https://a.example/ javascript:alert(1) mailto:x@y.z")).toEqual(["https://a.example/"]);
  });
});

describe("pickShareLink / messageWords", () => {
  it("prefers an explicit url, then the text, then the title", () => {
    expect(pickShareLink({ url: "example.com/a", text: "https://b.example" })).toBe("https://example.com/a");
    expect(pickShareLink({ text: "no link", title: "see https://c.example" })).toBe("https://c.example/");
    expect(pickShareLink({ text: "nothing" })).toBeNull();
  });
  it("keeps the person's words without the links, title and text once each", () => {
    expect(messageWords({ title: "Great", text: "Great" })).toBe("Great");
    expect(messageWords({ title: "Look", text: "so good https://x.example/y" })).toBe("Look\nso good");
  });
});

describe("cleanReading", () => {
  it("drops replies with an unknown kind or no title, keeps a null kind, and trims long fields", () => {
    expect(cleanReading({ kind: "car", title: "x" })).toBeNull();
    expect(cleanReading({ kind: null, title: "x", categories: ["drama"] })).toEqual({ kind: null, title: "x", creator: null, note: null, categories: [], image_is_item: false, link_url: null });
    expect(cleanReading({ kind: "book", title: "  " })).toBeNull();
    expect(cleanReading(null)).toBeNull();
    const r = cleanReading({ kind: "book", title: "T", creator: "", note: "n".repeat(700) });
    expect(r?.creator).toBeNull();
    expect(r?.note).toHaveLength(600);
  });
  it("keeps only the kind's own categories", () => {
    expect(cleanReading({ kind: "movie", title: "T", categories: ["drama", "pop", "drama", "<script>"] })?.categories).toEqual(["drama"]);
    expect(cleanReading({ kind: "movie", title: "T" })?.categories).toEqual([]);
  });
});

describe("buildShareDraft", () => {
  const preview = {
    url: "https://x.example",
    title: "Page title",
    description: "Marketing copy",
    image: "http://insecure.example/i.png",
    siteName: null,
    creator: "Page Author",
    kind: "book" as const,
  };
  it("never uses the page description as the member's note", () => {
    const d = buildShareDraft({ link: "https://x.example", preview, reading: null, words: "" });
    expect(d.note).toBeNull();
    expect(d.creator).toBe("Page Author");
  });
  it("only keeps https cover images", () => {
    expect(buildShareDraft({ link: "https://x.example", preview, reading: null, words: "" }).image_url).toBeNull();
  });
  it("keeps the model's null note rather than falling back to raw text", () => {
    const d = buildShareDraft({
      link: null,
      preview: null,
      reading: { kind: "place", title: "Café", creator: null, note: null, categories: ["cafe"], image_is_item: false },
      words: "lol",
    });
    expect(d).toMatchObject({ kind: "place", title: "Café", note: null, categories: ["cafe"], sources: ["ai"] });
  });
  it("falls back to the page's kind, without the reading's categories, when the reading has no kind", () => {
    const d = buildShareDraft({
      link: "https://x.example",
      preview: { ...preview, kind: "book" },
      reading: { kind: null, title: "Thing", creator: null, note: null, categories: [], image_is_item: false },
      words: "",
    });
    expect(d).toMatchObject({ kind: "book", title: "Thing", categories: [] });
  });
});

describe("kind hints and shared images", () => {
  const reading = (over: object = {}) => ({ kind: "movie" as const, title: "T", creator: null, note: null, categories: [], image_is_item: false, ...over });
  it("uses the section the member started from when nothing else names a kind", () => {
    expect(buildShareDraft({ link: null, preview: null, reading: null, words: "great", kindHint: "book" }).kind).toBe("book");
    expect(buildShareDraft({ link: null, preview: null, reading: reading({ kind: null }), words: "", kindHint: "book" }).kind).toBe("book");
    // What the reading saw wins over where the member started.
    expect(buildShareDraft({ link: null, preview: null, reading: reading(), words: "", kindHint: "book" }).kind).toBe("movie");
  });
  it("attaches the shared image only when it shows the thing itself, or when nothing read it", () => {
    expect(buildShareDraft({ link: null, preview: null, reading: reading({ image_is_item: true }), words: "", image: "i1" }).images).toEqual(["i1"]);
    expect(buildShareDraft({ link: null, preview: null, reading: reading({ image_is_item: false }), words: "", image: "i1" }).images).toEqual([]);
    const unread = buildShareDraft({ link: null, preview: null, reading: null, words: "", image: "i1" });
    expect(unread).toMatchObject({ images: ["i1"], sources: ["image"] });
  });
});

describe("shareParamsFromSearch", () => {
  it("reads what a share target sends, and ignores an empty share", () => {
    expect(shareParamsFromSearch("?text=hi%20https%3A%2F%2Fa.example&title=T")).toEqual({
      text: "hi https://a.example",
      url: undefined,
      title: "T",
    });
    expect(shareParamsFromSearch("?text=&url=")).toBeNull();
  });
});

describe("draftNeedsCover", () => {
  const base = { kind: "movie" as const, title: "Past Lives", creator: null, note: null, link_url: null, image_url: null, cover_source: null, categories: [], images: [], sources: ["ai" as const] };
  it("looks a cover up only for a known thing with no picture of its own", () => {
    expect(draftNeedsCover(base)).toBe(true);
    expect(draftNeedsCover({ ...base, image_url: "https://img.example.com/p.jpg" })).toBe(false);
    expect(draftNeedsCover({ ...base, images: ["11111111-1111-4111-8111-111111111111"] })).toBe(false);
    expect(draftNeedsCover({ ...base, kind: null })).toBe(false);
    expect(draftNeedsCover({ ...base, title: null })).toBe(false);
  });
});

describe("verifiedLink", () => {
  const results = ["https://www.imdb.com/title/tt13238346/", "https://en.wikipedia.org/wiki/Past_Lives_(film)", "http://insecure.example.com/x"];
  it("keeps a link that one of the search results is, whatever the www or trailing slash", () => {
    expect(verifiedLink("https://imdb.com/title/tt13238346", results)).toBe("https://imdb.com/title/tt13238346");
    expect(verifiedLink("https://en.wikipedia.org/wiki/Past_Lives_(film)", results)).toBe("https://en.wikipedia.org/wiki/Past_Lives_(film)");
  });
  it("drops a link the search never returned, a non-https link, a search page or a social post", () => {
    expect(verifiedLink("https://www.imdb.com/title/tt0000001/", results)).toBeNull();
    expect(verifiedLink("http://insecure.example.com/x", results)).toBeNull();
    expect(verifiedLink("https://www.google.com/search?q=past+lives", ["https://www.google.com/search?q=past+lives"])).toBeNull();
    expect(verifiedLink("https://shop.example.com/search?q=granola", ["https://shop.example.com/search?q=granola"])).toBeNull();
    expect(verifiedLink("https://www.instagram.com/p/abc/", ["https://www.instagram.com/p/abc/"])).toBeNull();
    expect(verifiedLink(null, results)).toBeNull();
  });
});

describe("looksLikeLogo", () => {
  it("spots logos and generic share cards, not product pictures", () => {
    expect(looksLikeLogo("https://res.cloudinary.com/sharkninja/image/upload/Logos/sharkninja-logo-opengraph-1200x630.jpg")).toBe(true);
    expect(looksLikeLogo("https://www.yeovalley.co.uk/_next/static/media/og-image.2135uw3d2tf3w.jpg")).toBe(true);
    expect(looksLikeLogo("https://static.openfoodfacts.org/images/logos/off-logo-vertical-white-social-media-preview.png")).toBe(true);
    expect(looksLikeLogo("https://i.ytimg.com/vi/eV_1_EeyVkg/hqdefault.jpg")).toBe(false);
    expect(looksLikeLogo("https://images.example.com/products/granola-500g.jpg")).toBe(false);
  });
});

describe("cleanReading link", () => {
  it("keeps an https link_url and drops anything else", () => {
    expect(cleanReading({ kind: "book", title: "Dune", link_url: "https://openlibrary.org/works/OL1W" })?.link_url).toBe("https://openlibrary.org/works/OL1W");
    expect(cleanReading({ kind: "book", title: "Dune", link_url: "javascript:alert(1)" })?.link_url).toBeNull();
    expect(cleanReading({ kind: "book", title: "Dune" })?.link_url).toBeNull();
  });
});
