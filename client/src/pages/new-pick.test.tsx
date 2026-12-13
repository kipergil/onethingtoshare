import { describe, expect, it } from "vitest";
import { buildPayload, valuesFrom } from "@/components/pick-form";
import { newPickHref } from "@/lib/new-pick-href";
import { draftWithStart, startFromSearch, startingValues, valuesFromDraft } from "./new-pick";

describe("a draft from a forwarded message", () => {
  it("fills the form, leaving unknown fields empty for the member", () => {
    const values = valuesFromDraft({
      kind: null,
      title: "Çiya Sofrası",
      creator: null,
      note: "Best lunch of my life",
      link_url: null,
      image_url: null,
      cover_source: null,
      categories: [],
      images: [],
      sources: ["ai"],
    });
    expect(values).toEqual({ ...valuesFrom(), title: "Çiya Sofrası", note: "Best lunch of my life" });
  });

  it("is sent in full when the member shares it", () => {
    const initial = valuesFromDraft({
      kind: "movie",
      title: "Past Lives",
      creator: "Celine Song",
      note: "Watch it",
      link_url: "https://letterboxd.com/film/past-lives/",
      image_url: "https://img.example.com/p.jpg",
      cover_source: null,
      categories: ["drama", "romance"],
      images: [],
      sources: ["page", "ai"],
    });
    expect(buildPayload("create", initial, initial)).toEqual({
      kind: "movie",
      title: "Past Lives",
      creator: "Celine Song",
      note: "Watch it",
      link_url: "https://letterboxd.com/film/past-lives/",
      image_url: "https://img.example.com/p.jpg",
      categories: ["drama", "romance"],
      status: "published",
    });
  });
});

describe("starting from a kind's feed", () => {
  it("the Share button carries the kind and its category, and nothing from other pages", () => {
    expect(newPickHref("/kind/movie", "")).toBe("/new?kind=movie");
    expect(newPickHref("/kind/movie", "?category=drama")).toBe("/new?kind=movie&category=drama");
    expect(newPickHref("/kind/movie", "?category=jazz")).toBe("/new?kind=movie");
    expect(newPickHref("/kind/nonsense", "")).toBe("/new");
    expect(newPickHref("/", "?category=drama")).toBe("/new");
    expect(newPickHref("/p/123", "")).toBe("/new");
  });

  it("preselects that kind and tag in the form", () => {
    expect(startFromSearch("?kind=movie&category=drama")).toEqual({ kind: "movie", category: "drama" });
    expect(startFromSearch("?kind=movie&category=jazz")).toEqual({ kind: "movie" });
    expect(startFromSearch("?kind=activity")).toEqual({});
    expect(startingValues({ kind: "movie", category: "drama" })).toMatchObject({ kind: "movie", categories: ["drama"] });
  });

  it("keeps the starting tag when the draft lands on the same kind, not when it doesn't", () => {
    const draft = { kind: "movie" as const, title: "Past Lives", creator: null, note: null, link_url: null, image_url: null, cover_source: null, categories: ["romance"], images: [], sources: ["ai" as const] };
    expect(draftWithStart(draft, { kind: "movie", category: "drama" }).categories).toEqual(["drama", "romance"]);
    expect(draftWithStart({ ...draft, kind: "book", categories: [] }, { kind: "movie", category: "drama" }).categories).toEqual([]);
  });
});
