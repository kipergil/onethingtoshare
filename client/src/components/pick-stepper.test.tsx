import { describe, expect, it } from "vitest";
import { tagFromFeed } from "./pick-stepper";

describe("tagFromFeed", () => {
  it("takes the tag of the feed the item was opened from, for the same type only", () => {
    expect(tagFromFeed("/kind/place?category=bakery&img=1", "place")).toBe("bakery");
    expect(tagFromFeed("/kind/place?category=bakery", "recipe")).toBeNull();
    expect(tagFromFeed("/kind/place", "place")).toBeNull();
    expect(tagFromFeed("/u/ada", "place")).toBeNull();
    expect(tagFromFeed(null, "place")).toBeNull();
  });
});
