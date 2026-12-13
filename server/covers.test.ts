import { describe, expect, it } from "vitest";
import { createCoverFinder, type FetchJson } from "./lib/covers.js";

/** A fake internet: answers by host, and records every address asked for. */
function web(answers: Record<string, (url: URL) => unknown>) {
  const asked: string[] = [];
  const fetchJson: FetchJson = async (raw) => {
    asked.push(raw);
    const url = new URL(raw);
    const answer = answers[url.host];
    if (!answer) throw new Error(`no route to ${url.host}`);
    const body = answer(url);
    if (body instanceof Error) throw body;
    return JSON.parse(JSON.stringify(body));
  };
  return { fetchJson, asked };
}

const quiet = () => {};
const wikiSearch = (pages: object[]) => ({ pages });
const wikiSummary = (source: string, width = 500) => ({ originalimage: { source, width }, thumbnail: { source: source + "?thumb", width: 320 } });

describe("cover lookup", () => {
  it("films: Wikipedia's poster, for the article that is the film by that director", async () => {
    const { fetchJson, asked } = web({
      "en.wikipedia.org": (u) =>
        u.pathname.includes("/search/")
          ? wikiSearch([
              { title: "Past Lives", key: "Past_Lives", description: "Topics referred to by the same term" },
              { title: "Past Lives (film)", key: "Past_Lives_(film)", description: "2023 film by Celine Song" },
            ])
          : wikiSummary("https://upload.wikimedia.org/wikipedia/en/d/da/Past_Lives_film_poster.png"),
    });
    const cover = await createCoverFinder(fetchJson, quiet)({ kind: "movie", title: "Past Lives", creator: "Celine Song" });
    expect(cover).toEqual({ image_url: "https://upload.wikimedia.org/wikipedia/en/d/da/Past_Lives_film_poster.png", source: "wikipedia" });
    expect(asked[1]).toContain("/page/summary/Past_Lives_(film)");
  });

  it("falls through to the next catalogue when the first has no match or fails", async () => {
    const { fetchJson } = web({
      "en.wikipedia.org": () => new Error("429"),
      "itunes.apple.com": () => ({
        results: [
          { trackName: "Past Lives", artistName: "Someone Else", artworkUrl100: "https://is1-ssl.mzstatic.com/a/wrong.jpg/100x100bb.jpg" },
          { trackName: "Past Lives", artistName: "Celine Song", artworkUrl100: "https://is1-ssl.mzstatic.com/a/right.jpg/100x100bb.jpg" },
        ],
      }),
    });
    const cover = await createCoverFinder(fetchJson, quiet)({ kind: "movie", title: "Past Lives", creator: "Celine Song" });
    expect(cover).toEqual({ image_url: "https://is1-ssl.mzstatic.com/a/right.jpg/600x600bb.jpg", source: "itunes" });
  });

  it("books: an Open Library edition with a cover, by that author", async () => {
    const { fetchJson } = web({
      "openlibrary.org": () => ({
        docs: [
          { title: "1984", author_name: ["George Orwell"] }, // no cover
          { title: "1984", author_name: ["Someone Else"], cover_i: 1 },
          { title: "Nineteen Eighty-Four", author_name: ["George Orwell"], cover_i: 2 },
          { title: "1984", author_name: ["George Orwell"], cover_i: 9267242 },
        ],
      }),
    });
    const cover = await createCoverFinder(fetchJson, quiet)({ kind: "book", title: "1984", creator: "George Orwell" });
    expect(cover).toEqual({ image_url: "https://covers.openlibrary.org/b/id/9267242-L.jpg", source: "open_library" });
  });

  it("products: the shared brand must be on the product", async () => {
    const { fetchJson } = web({
      "search.openfoodfacts.org": () => ({
        hits: [
          { product_name: "Crunchy Granola", brands: ["Kellogg's"], image_front_url: "https://images.openfoodfacts.org/wrong.jpg" },
          { product_name: "Granola Crunchy", brands: ["xx:Migros"], image_front_url: "https://images.openfoodfacts.org/right.jpg" },
        ],
      }),
    });
    const find = createCoverFinder(fetchJson, quiet);
    expect(await find({ kind: "supermarket_product", title: "Crunchy granola", creator: "Migros" })).toEqual({
      image_url: "https://images.openfoodfacts.org/right.jpg",
      source: "open_food_facts",
    });
    expect(await find({ kind: "supermarket_product", title: "Crunchy granola", creator: "Lidl" })).toBeNull();
  });

  it("gives no cover rather than a lookalike, a logo or a non-https picture", async () => {
    const { fetchJson } = web({
      "en.wikipedia.org": (u) =>
        u.pathname.includes("/search/")
          ? wikiSearch([{ title: "Galata Tower", key: "Galata_Tower", description: "Medieval stone tower in Istanbul" }])
          : wikiSummary("https://upload.wikimedia.org/wikipedia/en/f/fe/Galata_Tower_logo.png"),
      "itunes.apple.com": () => ({ results: [{ collectionName: "The Polar Bear Family & Me", artistName: "BBC", artworkUrl100: "https://x/100x100bb.jpg" }] }),
    });
    const find = createCoverFinder(fetchJson, quiet);
    expect(await find({ kind: "place", title: "Galata Tower", creator: null })).toBeNull();
    expect(await find({ kind: "series", title: "The Bear", creator: null })).toBeNull();
  });

  it("never asks anyone about a service", async () => {
    const { fetchJson, asked } = web({});
    expect(await createCoverFinder(fetchJson, quiet)({ kind: "service", title: "Bob's Plumbing", creator: null })).toBeNull();
    expect(asked).toEqual([]);
  });
});
