import { describe, expect, it } from "vitest";
import { FEED_SUBTITLE, feedSubtitle } from "./feed-subtitle";

describe("feedSubtitle", () => {
  it("is the feed's own line when nothing is chosen", () => {
    expect(feedSubtitle({})).toBe(FEED_SUBTITLE);
  });
  it("follows the type, then the tag", () => {
    expect(feedSubtitle({ kind: "place" })).toBe("Places — the ones people here swear by, each with a line on why.");
    expect(feedSubtitle({ kind: "supermarket_product", category: "cheese" })).toBe(
      "Supermarket products tagged “Cheese” — the ones people here swear by, each with a line on why.",
    );
  });
  it("adds the picture and link filters, and names a custom feed", () => {
    expect(feedSubtitle({ img: true })).toBe("Everything with a picture — the ones people here swear by, each with a line on why.");
    expect(feedSubtitle({ kind: "book", img: true, link: true })).toBe("Books with a picture and a link — the ones people here swear by, each with a line on why.");
    expect(feedSubtitle({ custom: true, link: true })).toBe("The types you chose with a link — the ones people here swear by, each with a line on why.");
  });
});
