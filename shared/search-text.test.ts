import { describe, expect, it } from "vitest";
import { ALL_CATEGORY_VALUES } from "./categories.js";
import { CATEGORY_LABELS_TR } from "./categories-tr.js";
import { foldText, searchTextOf, searchWords } from "./search-text.js";

describe("foldText", () => {
  it("lowercases the Turkish way and keeps plain letters, so typing without Turkish letters matches", () => {
    expect(foldText("SUCUĞU")).toBe("sucugu");
    expect(foldText("İSKENDER")).toBe("iskender");
    expect(foldText("ISPANAK ıspanak")).toBe("ispanak ispanak");
    expect(foldText("Kaşar Çiğ Köfte Gözleme Üzüm")).toBe("kasar cig kofte gozleme uzum");
    expect(foldText("  Café   crème ")).toBe("cafe creme");
    expect(foldText(null)).toBe("");
  });

  it("splits a search into folded words", () => {
    expect(searchWords("  Fırın  KAŞAR ")).toEqual(["firin", "kasar"]);
  });
});

describe("searchTextOf", () => {
  it("holds the title, maker, note, both translations and the tags in English and Turkish", () => {
    const text = searchTextOf({
      kind: "supermarket_product",
      title: "Waitrose Roasted Pecans",
      creator: "Waitrose",
      note: "Lightly salted",
      title_tr: "Waitrose Kavrulmuş Pekan Cevizi",
      note_tr: "Hafif tuzlu",
      categories: "snacks",
    });
    for (const w of ["pecans", "waitrose", "lightly", "ceviz", "tuzlu", "snacks", "atistirmalik"]) expect(text).toContain(w);
  });
});

describe("CATEGORY_LABELS_TR", () => {
  it("names every tag in Turkish", () => {
    expect(ALL_CATEGORY_VALUES.filter((v) => !CATEGORY_LABELS_TR[v])).toEqual([]);
  });
});
