import { describe, expect, it } from "vitest";
import { PICK_KINDS } from "./enums.js";
import { MAX_CATEGORIES_PER_PICK, PICK_CATEGORIES, categoryValues, keepCategories } from "./categories.js";

describe("category lists", () => {
  it("give every kind its own list", () => {
    for (const kind of PICK_KINDS) expect(PICK_CATEGORIES[kind].length).toBeGreaterThan(5);
  });

  it("can be filtered by substring: within a kind no value contains another, and none contains a comma", () => {
    for (const kind of PICK_KINDS) {
      const values = categoryValues(kind);
      expect(new Set(values).size).toBe(values.length);
      for (const a of values) {
        expect(a).toMatch(/^[a-z][a-z_]*$/);
        for (const b of values) if (a !== b) expect(b.includes(a), `${kind}: "${b}" contains "${a}"`).toBe(false);
      }
    }
  });
});

describe("keepCategories", () => {
  it("keeps only the kind's own categories, once each, in the order given, up to the limit", () => {
    expect(keepCategories("movie", ["drama", "pop", "drama", "comedy"])).toEqual(["drama", "comedy"]);
    expect(keepCategories("music", ["drama", "pop"])).toEqual(["pop"]);
    expect(keepCategories("movie", null)).toEqual([]);
    expect(keepCategories("movie", categoryValues("movie"))).toHaveLength(MAX_CATEGORIES_PER_PICK);
  });
});
