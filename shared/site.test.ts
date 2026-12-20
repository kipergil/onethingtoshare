import { describe, expect, it } from "vitest";
import { SITE_URL, canonicalUrl } from "./site.js";

describe("canonicalUrl", () => {
  it("puts every page on the site's own host", () => {
    expect(canonicalUrl("/p/abc")).toBe(`${SITE_URL}/p/abc`);
    expect(canonicalUrl("/")).toBe(`${SITE_URL}/`);
    expect(canonicalUrl("")).toBe(`${SITE_URL}/`);
  });

  it("drops the query, the hash and a trailing slash, so one page has one address", () => {
    expect(canonicalUrl("/collections/?q=sucuk#top")).toBe(`${SITE_URL}/collections`);
    expect(canonicalUrl("/kind/place/")).toBe(`${SITE_URL}/kind/place`);
  });
});
