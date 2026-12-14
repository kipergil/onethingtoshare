import { describe, expect, it } from "vitest";
import { activeCount, href, readFeedSearch } from "./feed-search";
import { searchRedirect } from "./search";

describe("feed search state", () => {
  it("reads the type from the path and the tag from ?category=, trimming the words", () => {
    const s = readFeedSearch("?q=+granola+&category=fiction&img=1&link=1&top=1", "book");
    expect(s).toEqual({ q: "granola", sel: { book: ["fiction"] }, img: true, link: true, top: true, sort: "best" });
    expect(href(s)).toBe("/kind/book?category=fiction&q=granola&img=1&link=1&top=1");
    expect(href({ q: "   " })).toBe("/");
  });

  it("keeps the order in the address, leaving out the default and unknown ones", () => {
    const s = readFeedSearch("?sort=most_liked", "place");
    expect(s.sort).toBe("most_liked");
    expect(href(s)).toBe("/kind/place?sort=most_liked");
    expect(href({ ...s, sort: "best" })).toBe("/kind/place");
    expect(readFeedSearch("?sort=random").sort).toBe("best");
  });

  it("reads several types and tags from ?types=, dropping unknown ones", () => {
    const s = readFeedSearch("?types=recipe:italian,recipe:quick,place,activity,book:jazz");
    expect(s.sel).toEqual({ recipe: ["italian", "quick"], place: [] });
  });

  it("keeps the short /kind/ form for one type with at most one tag, and ?types= for anything wider", () => {
    expect(href({ sel: { book: [] } })).toBe("/kind/book");
    expect(href({ sel: { book: ["fiction"] }, q: "dune" })).toBe("/kind/book?category=fiction&q=dune");
    expect(href({ sel: { book: ["fiction", "poetry"] } })).toBe("/?types=book:fiction,book:poetry");
    expect(href({ sel: { place: [], recipe: ["italian"] }, top: true })).toBe("/?types=place,recipe:italian&top=1");
  });

  it("round-trips a wide selection through its address", () => {
    const s = readFeedSearch("?types=place,recipe:italian&q=tea&img=1");
    expect(readFeedSearch(href(s).split("?")[1])).toEqual(s);
  });

  it("counts each whole type, each tag and each flag, not the words", () => {
    expect(activeCount(readFeedSearch("?q=tea"))).toBe(0);
    expect(activeCount(readFeedSearch("?types=place,recipe:italian,recipe:quick&link=1"))).toBe(4);
  });
});

describe("old /search links", () => {
  it("keep a single type with its tag, the words and the flags", () => {
    expect(searchRedirect("?q=granola&types=book:fiction&img=1&top=1")).toBe("/kind/book?category=fiction&q=granola&img=1&top=1");
  });

  it("keep several types and tags too", () => {
    expect(searchRedirect("?q=tea&types=book,movie:drama&link=1")).toBe("/?types=movie:drama,book&q=tea&link=1");
    expect(searchRedirect("")).toBe("/");
    expect(searchRedirect("?types=activity")).toBe("/");
  });
});
