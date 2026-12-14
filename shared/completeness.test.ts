import { describe, expect, it } from "vitest";
import { completenessOf } from "./completeness.js";

describe("completenessOf", () => {
  it("scores a picture and a link one point each", () => {
    expect(completenessOf({})).toBe(0);
    expect(completenessOf({ link_url: "https://a.example" })).toBe(1);
    expect(completenessOf({ image_url: "https://a.example/i.jpg" })).toBe(1);
    expect(completenessOf({ images: ["f1"] })).toBe(1);
    expect(completenessOf({ image_url: "https://a.example/i.jpg", images: ["f1"], link_url: "https://a.example" })).toBe(2);
  });
  it("doesn't count a supermarket logo standing in for a picture", () => {
    expect(completenessOf({ image_url: "https://onethingtoshare.vercel.app/store-logos/tesco.png" })).toBe(0);
    expect(completenessOf({ image_url: "https://onethingtoshare.vercel.app/store-logos/tesco.png", images: ["f1"] })).toBe(1);
  });
  it("doesn't count blanks or an empty photo list", () => {
    expect(completenessOf({ image_url: "  ", images: [], link_url: "" })).toBe(0);
    expect(completenessOf({ image_url: null, images: null, link_url: null })).toBe(0);
  });
});
