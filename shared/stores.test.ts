import { describe, expect, it } from "vitest";
import { detectStore, isStoreLogo, storeFix, storeOfLink, storesIn } from "./stores.js";

const ORIGIN = "https://onethingtoshare.vercel.app";
const key = (p: Parameters<typeof detectStore>[0]) => {
  const r = detectStore(p);
  return r ? `${r.store.key}/${r.source}` : null;
};

describe("detectStore", () => {
  it("trusts a brand field that names a store, including its sub-ranges", () => {
    expect(key({ title: "Seeded Sourdough Bloomer", creator: "Lidl" })).toBe("lidl/brand");
    expect(key({ title: "Thick Cut Ribeye", creator: "Sainsbury's Taste the Difference" })).toBe("sainsburys/brand");
    expect(key({ title: "Olive oil", creator: "Kirkland Signature" })).toBe("costco/brand");
    expect(key({ title: "Frozen veg", creator: "Iceland" })).toBe("iceland/brand");
  });

  it("then the store's own site, on any subdomain", () => {
    expect(key({ title: "Butter", creator: "Lurpak", link_url: "https://www.tesco.com/groceries/p/123" })).toBe("tesco/link");
    expect(key({ title: "Pecans", link_url: "https://groceries.asda.com/product/9" })).toBe("asda/link");
    expect(storeOfLink("https://notesco.com/x")).toBeNull();
    expect(storeOfLink("not a url")).toBeNull();
  });

  it("then a title naming exactly one store", () => {
    expect(key({ title: "Waitrose Roasted Pecans" })).toBe("waitrose/title");
    expect(key({ title: "M&S Christmas Mixed Nuts" })).toBe("ms/title");
    expect(key({ title: "Tesco vs Asda Hummus", note: "Bought mine from Tesco." })).toBeNull();
  });

  it("then a note naming one store as where it's from, not as a comparison", () => {
    expect(key({ title: "Chargrilled Chicken", creator: "CP", note: "Handy ready-cooked chicken from Costco." })).toBe("costco/note");
    expect(key({ title: "Dolma", note: "Better than Tesco's version." })).toBeNull();
    expect(key({ title: "Silver Hill Duck", creator: "Silver Hill", note: "Find it in Asian markets, online and sometimes Ocado." })).toBeNull();
    expect(key({ title: "Stollen", note: "Lidl or Aldi both sell it at Christmas." })).toBeNull();
  });

  it("only matches whole names, and never takes 'Iceland' from text", () => {
    expect(storesIn("Aldington Farm Eggs")).toEqual([]);
    expect(storesIn("Rinaldi Pasta")).toEqual([]);
    expect(storesIn("The best of Lidl's stollen").map((s) => s.key)).toEqual(["lidl"]);
    expect(key({ title: "Skyr", note: "Like the yoghurt we had in Iceland." })).toBeNull();
  });
});

describe("storeFix", () => {
  it("gives a product with no picture its store's logo, served by the app", () => {
    const fix = storeFix({ title: "Seeded Bloomer", creator: "Lidl" }, `${ORIGIN}/`);
    expect(fix?.patch).toEqual({ image_url: `${ORIGIN}/store-logos/lidl.png` });
    expect(isStoreLogo(fix?.patch.image_url)).toBe(true);
  });

  it("never replaces a picture or a photo", () => {
    expect(storeFix({ title: "Seeded Bloomer", creator: "Lidl", image_url: "https://img.example/a.jpg" }, ORIGIN)).toBeNull();
    expect(storeFix({ title: "Seeded Bloomer", creator: "Lidl", images: ["f1"] }, ORIGIN)).toBeNull();
  });

  it("fills an empty brand only for the store's own label (named in the title)", () => {
    expect(storeFix({ title: "Waitrose Roasted Pecans", image_url: "https://img.example/a.jpg" }, ORIGIN)?.patch).toEqual({ creator: "Waitrose" });
    expect(storeFix({ title: "Roasted Pecans", link_url: "https://www.waitrose.com/p/1" }, ORIGIN)?.patch).toEqual({ image_url: `${ORIGIN}/store-logos/waitrose.png` });
    expect(storeFix({ title: "Waitrose Pecans", creator: "Whitworths" }, ORIGIN)?.patch).toEqual({ image_url: `${ORIGIN}/store-logos/waitrose.png` });
  });

  it("changes nothing when no store is certain", () => {
    expect(storeFix({ title: "Membrillo", creator: "Pajarrop" }, ORIGIN)).toBeNull();
  });
});
