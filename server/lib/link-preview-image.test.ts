import { parsePreview, productImage } from "./link-preview.js";

const page = (head: string) => `<html><head><title>Item</title>${head}</head><body></body></html>`;

describe("productImage (pages without a sharing picture)", () => {
  it("reads a JSON-LD Product's image: a URL, a list, an ImageObject, or inside @graph", () => {
    const ld = (data: unknown) => page(`<script type="application/ld+json">${JSON.stringify(data)}</script>`);
    expect(productImage(ld({ "@type": "Product", image: "https://cdn.example/a.jpg" }))).toBe("https://cdn.example/a.jpg");
    expect(productImage(ld({ "@type": "Product", image: ["https://cdn.example/b.jpg"] }))).toBe("https://cdn.example/b.jpg");
    expect(productImage(ld({ "@graph": [{ "@type": "Product", image: { "@type": "ImageObject", url: "https://cdn.example/c.jpg" } }] }))).toBe("https://cdn.example/c.jpg");
  });

  it("ignores JSON-LD that isn't a product", () => {
    expect(productImage(page(`<script type="application/ld+json">${JSON.stringify({ "@type": "Organization", image: "https://cdn.example/logo.png" })}</script>`))).toBeNull();
  });

  it("falls back to the image the page preloads, picking a ~1000px size", () => {
    const html = page(`<link rel="preload" as="image" imageSrcSet="https://cdn.example/w_320/p.jpg 320w, https://cdn.example/w_1024/p.jpg 1024w, https://cdn.example/w_2560/p.jpg 2560w"/>`);
    expect(productImage(html)).toBe("https://cdn.example/w_1024/p.jpg");
  });

  it("is only used when there is no og:image", () => {
    const html = page(`<meta property="og:image" content="https://cdn.example/og.jpg"><link rel="preload" as="image" href="https://cdn.example/other.jpg">`);
    expect(parsePreview(html, "https://shop.example/p/1").image).toBe("https://cdn.example/og.jpg");
    expect(parsePreview(page(`<link rel="preload" as="image" href="/img/p.jpg">`), "https://shop.example/p/1").image).toBe("https://shop.example/img/p.jpg");
  });
});
