import { describe, expect, it } from "vitest";
import { quickLinkFor } from "./quick-links.js";

describe("quickLinkFor", () => {
  it("picks the service by kind", () => {
    expect(quickLinkFor({ kind: "movie", title: "Past Lives", creator: "Celine Song" })).toEqual({
      id: "imdb", label: "IMDb", href: "https://www.imdb.com/find/?q=Past%20Lives&s=tt",
    });
    expect(quickLinkFor({ kind: "series", title: "The Bear" })?.id).toBe("imdb");
    expect(quickLinkFor({ kind: "place", title: "Çiya Sofrası", creator: "Kadıköy" })?.href).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Çiya Sofrası, Kadıköy")}`,
    );
    expect(quickLinkFor({ kind: "electronics", title: "BM250 Bread Maker", creator: "Kenwood" })?.href).toBe(
      "https://www.amazon.co.uk/s?k=BM250%20Bread%20Maker%20Kenwood",
    );
    for (const kind of ["book", "music", "podcast", "service", "supermarket_product", "clothing", "recipe"] as const) {
      expect(quickLinkFor({ kind, title: "X" })?.id).toBe("google");
    }
  });

  it("doesn't repeat the brand when the title already names it", () => {
    expect(quickLinkFor({ kind: "supermarket_product", title: "Mutti Passata", creator: "mutti" })?.href).toBe(
      "https://www.google.com/search?q=Mutti%20Passata",
    );
  });

  it("is left out when the item's own link already goes there", () => {
    expect(quickLinkFor({ kind: "movie", title: "X", link_url: "https://m.imdb.com/title/tt1/" })).toBeNull();
    expect(quickLinkFor({ kind: "place", title: "X", link_url: "https://maps.app.goo.gl/abc" })).toBeNull();
    expect(quickLinkFor({ kind: "place", title: "X", link_url: "https://www.google.com/maps/search/?api=1&query=X" })).toBeNull();
    expect(quickLinkFor({ kind: "electronics", title: "X", link_url: "https://www.amazon.co.uk/dp/B0" })).toBeNull();
    expect(quickLinkFor({ kind: "recipe", title: "X", link_url: "https://www.google.com/search?q=X" })).toBeNull();
    // A different site keeps the quick link.
    expect(quickLinkFor({ kind: "place", title: "X", link_url: "https://www.google.com/search?q=X" })?.id).toBe("maps");
    expect(quickLinkFor({ kind: "movie", title: "X", link_url: "not a url" })?.id).toBe("imdb");
  });
});
