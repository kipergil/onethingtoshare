import { describe, expect, it } from "vitest";
import { FILTER_KIND_ORDER, PICK_KINDS } from "./enums.js";
import { feedShowParam, isCustomFeed, narrowSelection, parseFeedFilters, shownKinds, toFeedFilters } from "./feed.js";

describe("feed filters", () => {
  it("reads kinds and kind tags, dropping unknown kinds and tags of another kind", () => {
    expect(parseFeedFilters(["movie", "book:fiction", "book:crime_thriller", "activity", "movie:fiction", "place:bakery:x", "book:fiction"])).toEqual({
      movie: [],
      book: ["fiction", "crime_thriller"],
    });
  });

  it("a whole kind wins over its tags, in either order", () => {
    expect(parseFeedFilters(["book:fiction", "book"])).toEqual({ book: [] });
    expect(parseFeedFilters(["book", "book:fiction"])).toEqual({ book: [] });
  });

  it("writes entries back in the kinds' order, and every kind shown whole as everything ([])", () => {
    expect(toFeedFilters({ book: ["crime_thriller"], movie: [] })).toEqual(["movie", "book:crime_thriller"]);
    const all = Object.fromEntries(PICK_KINDS.map((k) => [k, []]));
    expect(toFeedFilters(all)).toEqual([]);
    expect(toFeedFilters({ ...all, book: ["crime_thriller"] })).toContain("book:crime_thriller");
  });

  it("an empty choice shows every kind, and is not custom", () => {
    expect(shownKinds({})).toEqual([...FILTER_KIND_ORDER]);
    expect(shownKinds({ recipe: [], movie: [] })).toEqual(["recipe", "movie"]);
    expect(isCustomFeed({})).toBe(false);
    expect(isCustomFeed({ movie: [] })).toBe(true);
    expect(feedShowParam([])).toBeUndefined();
    expect(feedShowParam(["nonsense"])).toBeUndefined();
    expect(feedShowParam(["recipe:dessert", "movie"])).toBe("movie,recipe:dessert");
  });
});

describe("narrowSelection", () => {
  it("keeps only what is inside the outer selection", () => {
    expect(narrowSelection({ place: ["bakery", "market"] }, { place: ["bakery"] })).toEqual({ place: ["bakery"] });
    expect(narrowSelection({ place: ["bakery", "market"] }, { place: [] })).toEqual({ place: ["bakery", "market"] });
    expect(narrowSelection({ place: [] }, { place: ["cafe"] })).toEqual({ place: ["cafe"] });
    expect(narrowSelection({}, { recipe: ["dessert"] })).toEqual({ recipe: ["dessert"] });
    expect(narrowSelection({ place: ["bakery"] }, {})).toEqual({ place: ["bakery"] });
  });
  it("is null when nothing is left, never 'everything'", () => {
    expect(narrowSelection({ place: ["bakery"] }, { place: ["cafe"] })).toBeNull();
    expect(narrowSelection({ place: [] }, { recipe: [] })).toBeNull();
  });
});
