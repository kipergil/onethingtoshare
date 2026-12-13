import { describe, expect, it } from "vitest";
import { buildPayload, valuesFrom } from "@/components/pick-form";
import { valuesFromDraft } from "./new-pick";

describe("a draft from a forwarded message", () => {
  it("fills the form, leaving unknown fields empty for the member", () => {
    const values = valuesFromDraft({
      kind: null,
      title: "Çiya Sofrası",
      creator: null,
      note: "Best lunch of my life",
      link_url: null,
      image_url: null,
      categories: [],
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
      categories: ["drama", "romance"],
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
