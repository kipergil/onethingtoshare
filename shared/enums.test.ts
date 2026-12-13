import { describe, expect, it } from "vitest";
import { FILTER_KIND_ORDER, PICK_KINDS } from "./enums.js";
import { shownKinds } from "./feed.js";

describe("FILTER_KIND_ORDER", () => {
  it("lists every kind exactly once", () => {
    expect([...FILTER_KIND_ORDER].sort()).toEqual([...PICK_KINDS].sort());
  });
  it("orders a member's feed tabs too", () => {
    expect(shownKinds({ movie: [], place: [], supermarket_product: ["cheese"] })).toEqual(["supermarket_product", "place", "movie"]);
  });
});
