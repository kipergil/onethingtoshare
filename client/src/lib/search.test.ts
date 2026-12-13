import { describe, expect, it } from "vitest";
import { isEmptySearch, readSearch, searchApiParams, toggleKind, toggleTag, writeSearch } from "./search";

describe("search state", () => {
  it("round-trips through the URL", () => {
    const s = readSearch("?q=granola&types=book:fiction,movie&img=1&link=1&top=1");
    expect(s).toEqual({ q: "granola", types: { book: ["fiction"], movie: [] }, img: true, link: true, top: true });
    expect(writeSearch(s)).toBe("q=granola&types=movie%2Cbook%3Afiction&img=1&link=1&top=1");
  });

  it("drops unknown types and tags that belong to another type", () => {
    expect(readSearch("?types=activity,book:drama,movie:drama").types).toEqual({ movie: ["drama"] });
  });

  it("sends the types to the feed API as its `show` filter", () => {
    const p = searchApiParams(readSearch("?q=+tea+&types=supermarket_product:cheese&img=1"));
    expect(Object.fromEntries(p)).toEqual({ q: "tea", show: "supermarket_product:cheese", img: "1" });
  });

  it("treats nothing chosen as an empty search", () => {
    expect(isEmptySearch(readSearch(""))).toBe(true);
    expect(isEmptySearch(readSearch("?q=%20"))).toBe(true);
    expect(isEmptySearch(readSearch("?img=1"))).toBe(false);
  });

  it("toggles a type, and its tags only within it", () => {
    let t = toggleKind({}, "book");
    expect(t).toEqual({ book: [] });
    t = toggleTag(t, "book", "fiction");
    expect(t).toEqual({ book: ["fiction"] });
    t = toggleTag(t, "book", "fiction");
    expect(t).toEqual({ book: [] });
    expect(toggleKind(t, "book")).toEqual({});
  });
});
