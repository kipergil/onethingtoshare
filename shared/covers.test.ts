import { describe, expect, it } from "vitest";
import {
  brandMatches,
  creatorMatches,
  httpsImage,
  isUsableWikiImage,
  largerArtwork,
  normalizeTitle,
  productNameMatches,
  titleMatches,
  wikiArticleMatches,
} from "./covers.js";

describe("titleMatches — a near miss is not a match", () => {
  it("ignores case, accents, brackets and punctuation", () => {
    expect(normalizeTitle("Amélie (2001 film)")).toBe("amelie");
    expect(titleMatches("Çiya Sofrası", "Ciya Sofrasi")).toBe(true);
    expect(titleMatches("Past Lives", "Past Lives (film)")).toBe(true);
    expect(titleMatches("Tomorrow, and Tomorrow, and Tomorrow", "Tomorrow and Tomorrow and Tomorrow")).toBe(true);
  });

  it("accepts the same title with or without a subtitle or season", () => {
    expect(titleMatches("Dune", "Dune: Part Two")).toBe(true);
    expect(titleMatches("The Bear", "The Bear, Season 2")).toBe(true);
  });

  it("refuses titles that only share words", () => {
    expect(titleMatches("The Bear", "The Polar Bear Family & Me")).toBe(false);
    expect(titleMatches("Past Lives", "Past Lives (soundtrack) Deluxe")).toBe(false);
    expect(titleMatches("Her", "Here")).toBe(false);
    expect(titleMatches("", "Anything")).toBe(false);
  });
});

describe("creatorMatches", () => {
  it("needs a shared name word when both sides name a maker", () => {
    expect(creatorMatches("Christopher Nolan", "Nolan, Christopher")).toBe(true);
    expect(creatorMatches("Celine Song", "2023 film by Celine Song")).toBe(true);
    expect(creatorMatches("Christopher Nolan", "Denis Villeneuve")).toBe(false);
  });

  it("passes when either side is silent", () => {
    expect(creatorMatches(null, "Denis Villeneuve")).toBe(true);
    expect(creatorMatches("Denis Villeneuve", "")).toBe(true);
  });
});

describe("Wikipedia articles", () => {
  const q = { kind: "movie" as const, title: "Past Lives", creator: "Celine Song" };
  it("must be the right kind, the right title and, when named, the right maker", () => {
    expect(wikiArticleMatches(q, { title: "Past Lives (film)", description: "2023 film by Celine Song" })).toBe(true);
    expect(wikiArticleMatches(q, { title: "Past Lives", description: "Topics referred to by the same term" })).toBe(false);
    expect(wikiArticleMatches(q, { title: "Past Lives (soundtrack)", description: "2023 film score by Christopher Bear" })).toBe(false);
    expect(wikiArticleMatches(q, { title: "Past Lives (film)", description: "2023 film by Someone Else" })).toBe(false);
    expect(wikiArticleMatches({ ...q, kind: "book" }, { title: "Past Lives (film)", description: "2023 film by Celine Song" })).toBe(false);
  });

  it("never offers a logo, flag or map as a cover", () => {
    expect(isUsableWikiImage("https://upload.wikimedia.org/wikipedia/en/d/da/Past_Lives_film_poster.png")).toBe(true);
    expect(isUsableWikiImage("https://upload.wikimedia.org/wikipedia/en/f/fe/Galata_Tower_logo.png")).toBe(false);
    expect(isUsableWikiImage("https://upload.wikimedia.org/x/Flag_of_Turkey.svg.png")).toBe(false);
  });
});

describe("products", () => {
  it("needs every word of the shared name, and the brand when one is given", () => {
    expect(productNameMatches("Granola", "Crunchy Granola Honey")).toBe(true);
    expect(productNameMatches("Sour cherry granola", "Cherry Granola")).toBe(false);
    expect(productNameMatches("Waitrose Roasted Pecans", "Waitrose roasted and salted pecan nuts")).toBe(true);
    expect(productNameMatches("Cherry tomatoes", "Cherry tomato passata")).toBe(true);
    expect(productNameMatches("Roasted Pecans", "Roasted walnuts")).toBe(false);
    expect(brandMatches("Migros", ["xx:Migros", "M-Classic"])).toBe(true);
    expect(brandMatches("Migros", ["Kellogg's"])).toBe(false);
    expect(brandMatches(null, ["Kellogg's"])).toBe(true);
  });
});

describe("image addresses", () => {
  it("only https, with tracking parameters dropped", () => {
    expect(httpsImage("//upload.wikimedia.org/a.jpg?utm_source=x")).toBe("https://upload.wikimedia.org/a.jpg");
    expect(httpsImage("http://images.example.com/a.jpg")).toBe("https://images.example.com/a.jpg");
    expect(httpsImage("javascript:alert(1)")).toBeNull();
    expect(httpsImage("")).toBeNull();
  });

  it("asks Apple for a larger size of the same artwork", () => {
    expect(largerArtwork("https://is1-ssl.mzstatic.com/image/thumb/a/b.png/100x100bb.jpg")).toBe("https://is1-ssl.mzstatic.com/image/thumb/a/b.png/600x600bb.jpg");
  });
});
