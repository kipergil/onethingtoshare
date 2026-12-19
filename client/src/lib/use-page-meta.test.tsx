import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usePageMeta } from "./use-page-meta";

const DEFAULT = "The food, shops and places a group of friends swear by.";

beforeEach(() => {
  document.title = "Oburpedia";
  const meta = document.createElement("meta");
  meta.name = "description";
  meta.content = DEFAULT;
  document.head.appendChild(meta);
});
afterEach(() =>
  document.head.querySelector('meta[name="description"]')?.remove(),
);

const description = () =>
  document.head.querySelector<HTMLMetaElement>('meta[name="description"]')!
    .content;

describe("usePageMeta", () => {
  it("sets the page title and description, and restores the site defaults on leave", () => {
    const { unmount } = renderHook(() =>
      usePageMeta("Hayfene Köfte Baharatı", "The best köfte spice  mix."),
    );
    expect(document.title).toBe("Hayfene Köfte Baharatı · Oburpedia");
    expect(description()).toBe("The best köfte spice mix.");
    unmount();
    expect(document.title).toBe("Oburpedia");
    expect(description()).toBe(DEFAULT);
  });

  it("keeps a long description under the search-result length", () => {
    renderHook(() => usePageMeta("Long", "word ".repeat(80)));
    expect(description().length).toBeLessThanOrEqual(160);
    expect(description().endsWith("…")).toBe(true);
  });

  it("leaves the defaults alone until the title is known", () => {
    renderHook(() => usePageMeta(undefined, "ignored"));
    expect(document.title).toBe("Oburpedia");
    expect(description()).toBe(DEFAULT);
  });
});
