import { describe, expect, it } from "vitest";
import { resultTitle } from "./feed-subtitle";

describe("resultTitle", () => {
  it("counts everything when nothing is chosen", () => {
    expect(resultTitle({ total: 2738 })).toBe("Results (2,738) items found");
    expect(resultTitle({ total: 1 })).toBe("Results (1) item found");
  });
  it("names the type, then the tag", () => {
    expect(resultTitle({ total: 889, sel: { place: [] } })).toBe("Results (889) places found");
    expect(resultTitle({ total: 1, sel: { place: [] } })).toBe("Results (1) place found");
    expect(resultTitle({ total: 12, sel: { supermarket_product: ["cheese"] } })).toBe("Results (12) supermarket products tagged “Cheese” found");
  });
  it("joins several tags of one type with “or”, and calls several types items", () => {
    expect(resultTitle({ total: 40, sel: { recipe: ["italian", "quick"] } })).toBe("Results (40) recipes tagged “Italian” or “Quick & easy” found");
    expect(resultTitle({ total: 900, sel: { place: [], recipe: ["italian"] } })).toBe("Results (900) items found");
  });
  it("adds the picture and link filters and the search words", () => {
    expect(resultTitle({ total: 558, img: true })).toBe("Results (558) items with a picture found");
    expect(resultTitle({ total: 3, sel: { book: [] }, img: true, link: true, q: " dune " })).toBe("Results (3) books with a picture and a link found for “dune”");
  });
});
