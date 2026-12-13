import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import SearchPage from "./search";

function renderAt(path: string) {
  const [p, q = ""] = path.split("?");
  const loc = memoryLocation({ path: p, searchPath: q, record: true });
  render(
    <Router hook={loc.hook} searchHook={loc.searchHook}>
      <SearchPage />
    </Router>,
  );
  return loc;
}

describe("/search", () => {
  it("sends an old search link to the feed with the same type, tag, words and flags", () => {
    const loc = renderAt("/search?q=granola&types=book:fiction&img=1");
    expect(loc.history!.at(-1)).toBe("/kind/book?category=fiction&q=granola&img=1");
  });

  it("sends a bare /search to the feed", () => {
    expect(renderAt("/search").history!.at(-1)).toBe("/");
  });
});
