import { parseShopifyProduct, shopifyProductDataUrl } from "./link-preview.js";

describe("shopifyProductDataUrl", () => {
  it("maps a product page to its .js data, keeping locale and dropping the query", () => {
    expect(shopifyProductDataUrl("https://shop.example/products/roasted-pistachio?variant=1")).toBe("https://shop.example/products/roasted-pistachio.js");
    expect(shopifyProductDataUrl("https://shop.example/en-gb/collections/nuts/products/mix")).toBe("https://shop.example/en-gb/products/mix.js");
  });

  it("ignores anything that isn't a single product page", () => {
    expect(shopifyProductDataUrl("https://shop.example/collections/nuts")).toBeNull();
    expect(shopifyProductDataUrl("https://shop.example/products/mix/reviews")).toBeNull();
    expect(shopifyProductDataUrl("https://shop.example/products/mix.js")).toBeNull();
    expect(shopifyProductDataUrl("not a url")).toBeNull();
  });
});

describe("parseShopifyProduct", () => {
  it("reads title, maker, a protocol-relative picture and plain-text description", () => {
    const body = JSON.stringify({ title: "Roasted Pistachio", handle: "roasted-pistachio", vendor: "Sample Co", featured_image: "//cdn.example/p.jpg", description: "<p>Crunchy &amp; salty</p>" });
    expect(parseShopifyProduct(body)).toEqual({ title: "Roasted Pistachio", creator: "Sample Co", image: "https://cdn.example/p.jpg", description: "Crunchy & salty" });
  });

  it("refuses non-https pictures and anything that isn't a product", () => {
    expect(parseShopifyProduct(JSON.stringify({ title: "X", handle: "x", featured_image: "http://cdn.example/p.jpg" }))?.image).toBeNull();
    expect(parseShopifyProduct(JSON.stringify({ title: "X" }))).toBeNull();
    expect(parseShopifyProduct("<html>")).toBeNull();
  });
});
