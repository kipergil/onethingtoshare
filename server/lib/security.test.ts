import { describe, expect, it } from "vitest";
import { guessKind, parsePreview } from "./link-preview.js";
import { assertPublicUrl, buildCspDirectives, clerkFrontendApiFromKey, isPrivateAddress, type Resolver } from "./security.js";

const resolvesTo = (...addresses: string[]): Resolver => async () => addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));

describe("isPrivateAddress", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"])(
    "refuses %s",
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it.each(["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111"])("allows %s", (ip) => expect(isPrivateAddress(ip)).toBe(false));
});

describe("assertPublicUrl", () => {
  it("allows a public host", async () => {
    await expect(assertPublicUrl("https://example.com/a", resolvesTo("93.184.216.34"))).resolves.toBeInstanceOf(URL);
  });
  it("refuses a host that resolves to a private address", async () => {
    await expect(assertPublicUrl("https://evil.example", resolvesTo("93.184.216.34", "10.0.0.5"))).rejects.toThrow();
  });
  it("refuses the cloud metadata address, loopback literals, odd ports, credentials and other schemes", async () => {
    const r = resolvesTo("93.184.216.34");
    for (const url of ["http://169.254.169.254/latest", "http://127.0.0.1", "http://[::1]/", "https://example.com:8080", "https://u:p@example.com", "file:///etc/passwd", "gopher://example.com", "http://localhost"]) {
      await expect(assertPublicUrl(url, r), url).rejects.toThrow();
    }
  });
});

describe("CSP", () => {
  it("derives the Clerk host from the publishable key and allows it", () => {
    const key = "pk_test_" + Buffer.from("example-app.clerk.accounts.dev$").toString("base64");
    const host = clerkFrontendApiFromKey(key);
    expect(host).toBe("example-app.clerk.accounts.dev");
    const csp = buildCspDirectives({ clerkFrontendApi: host, dev: false });
    expect(csp.scriptSrc).toContain("https://example-app.clerk.accounts.dev");
    expect(csp.connectSrc).toContain("https://example-app.clerk.accounts.dev");
    expect(csp.scriptSrc).not.toContain("'unsafe-inline'");
  });
});

describe("parsePreview", () => {
  it("reads Open Graph tags in either attribute order and keeps only https images", () => {
    const html = `<html><head><title>Fallback</title>
      <meta property="og:title" content="London Falling &amp; more">
      <meta content="A mysterious death" name="description">
      <meta property="og:image" content="/cover.jpg"></head></html>`;
    expect(parsePreview(html, "https://books.example/item")).toEqual({
      title: "London Falling & more",
      description: "A mysterious death",
      image: "https://books.example/cover.jpg",
      siteName: null,
      creator: null,
      kind: null,
    });
    expect(parsePreview(`<meta property="og:image" content="http://x.example/a.jpg">`, "https://x.example").image).toBeNull();
  });

  it("takes a creator name but not a profile URL", () => {
    expect(parsePreview(`<meta name="author" content="Patrick Radden Keefe">`, "https://x.example").creator).toBe("Patrick Radden Keefe");
    expect(parsePreview(`<meta property="book:author" content="https://x.example/people/1">`, "https://x.example").creator).toBeNull();
    expect(parsePreview(`<meta property="product:brand" content="Oatly">`, "https://x.example").creator).toBe("Oatly");
  });
});

describe("guessKind", () => {
  it("uses og:type first, then the site", () => {
    expect(guessKind("video.movie", "https://www.imdb.com/title/tt1")).toBe("movie");
    expect(guessKind("video.tv_show", "https://www.imdb.com/title/tt2")).toBe("series");
    expect(guessKind("books.book", "https://example.com/b")).toBe("book");
    expect(guessKind("music.album", "https://example.com/a")).toBe("music");
    expect(guessKind(null, "https://open.spotify.com/show/abc")).toBe("podcast");
    expect(guessKind(null, "https://open.spotify.com/album/abc")).toBe("music");
    expect(guessKind("product", "https://www.tesco.com/groceries/en-GB/products/1")).toBe("supermarket_product");
    expect(guessKind(null, "https://www.migros.com.tr/sut-p-1")).toBe("supermarket_product");
  });

  it("says nothing when it isn't clear", () => {
    expect(guessKind("website", "https://example.com/")).toBeNull();
    expect(guessKind(null, "https://notspotify.com/show/x")).toBeNull();
    expect(guessKind(null, "not a url")).toBeNull();
  });
});
