import { describe, expect, it } from "vitest";
import { resultTitle } from "./feed-subtitle";

describe("resultTitle", () => {
  it("counts everything when nothing is chosen", () => {
    expect(resultTitle({ total: 2738 })).toBe("Results (2,738) items found");
    expect(resultTitle({ total: 1 })).toBe("Results (1) item found");
  });
  it("names the type, then the tag", () => {
    expect(resultTitle({ total: 889, kind: "place" })).toBe("Results (889) places found");
    expect(resultTitle({ total: 1, kind: "place" })).toBe("Results (1) place found");
    expect(resultTitle({ total: 12, kind: "supermarket_product", category: "cheese" })).toBe("Results (12) supermarket products tagged “Cheese” found");
  });
  it("adds the picture and link filters and the search words", () => {
    expect(resultTitle({ total: 558, img: true })).toBe("Results (558) items with a picture found");
    expect(resultTitle({ total: 3, kind: "book", img: true, link: true, q: " dune " })).toBe("Results (3) books with a picture and a link found for “dune”");
  });
});
