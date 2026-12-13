import { describe, expect, it } from "vitest";
import { advancedCount, keepAcrossTypes, readFeedSearch, resultLine, writeFeedSearch } from "./feed-search";
import { searchRedirect } from "./search";

describe("feed search state", () => {
  it("round-trips through the URL, trimming the words", () => {
    const s = readFeedSearch("?q=+granola+&category=fiction&img=1&link=1&top=1");
    expect(s).toEqual({ q: "granola", category: "fiction", img: true, link: true, top: true });
    expect(writeFeedSearch(s)).toBe("category=fiction&q=granola&img=1&link=1&top=1");
    expect(writeFeedSearch({ q: "   " })).toBe("");
  });

  it("carries the words and flags to another type, but not the tag", () => {
    expect(keepAcrossTypes(readFeedSearch("?q=tea&category=fiction&img=1"))).toBe("q=tea&img=1");
  });

  it("counts what sits behind the Filters toggle: the tag and each flag, not the words", () => {
    expect(advancedCount(readFeedSearch("?q=tea"))).toBe(0);
    expect(advancedCount(readFeedSearch("?q=tea&category=fiction&link=1"))).toBe(2);
  });

  it("says how many results, with the words", () => {
    expect(resultLine(1, "")).toBe("1 result");
    expect(resultLine(2738, "granola")).toBe("2,738 results for “granola”");
  });
});

describe("old /search links", () => {
  it("keep a single type with its tag, the words and the flags", () => {
    expect(searchRedirect("?q=granola&types=book:fiction&img=1&top=1")).toBe("/kind/book?category=fiction&q=granola&img=1&top=1");
  });

  it("search every type when they named several, or none", () => {
    expect(searchRedirect("?q=tea&types=book,movie:drama&link=1")).toBe("/?q=tea&link=1");
    expect(searchRedirect("")).toBe("/");
    expect(searchRedirect("?types=activity")).toBe("/");
  });
});
