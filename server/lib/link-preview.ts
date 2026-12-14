import http from "node:http";
import https from "node:https";
import type { PickKind } from "../../shared/enums.js";
import type { LinkPreview } from "../../shared/types.js";
import { assertPublicUrl, guardedLookup, SsrfError, type Resolver } from "./security.js";

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

interface RawResponse {
  status: number;
  location?: string;
  contentType: string;
  body: string;
}

/** A page (HTML) or a store's product data (JSON / Shopify's .js). Anything else is not read. */
type Want = "html" | "json";
const ACCEPT: Record<Want, [string, RegExp]> = {
  html: ["text/html,application/xhtml+xml", /text\/html|application\/xhtml/i],
  json: ["application/json,text/javascript", /application\/json|text\/javascript|application\/javascript/i],
};

function getOnce(url: URL, want: Want = "html"): Promise<RawResponse> {
  const lib = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: guardedLookup,
        timeout: TIMEOUT_MS,
        headers: { "user-agent": "OneThingToShare-LinkPreview/1.0", accept: ACCEPT[want][0] },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, contentType, body: "" });
        }
        if (!ACCEPT[want][1].test(contentType)) {
          res.destroy();
          return resolve({ status, contentType, body: "" });
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            res.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on("close", () => resolve({ status, contentType, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timed out")));
    req.on("error", reject);
    req.end();
  });
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
function decode(s: string): string {
  return s
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z0-9]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** og:type values that name a kind outright. */
const OG_TYPE_KINDS: Array<[RegExp, PickKind]> = [
  [/^video\.movie$/, "movie"],
  [/^video\.(tv_show|episode)$/, "series"],
  [/^(book|books\.book)$/, "book"],
  [/^music\./, "music"],
  [/^(restaurant\.|place$|business\.business$)/, "place"],
];

/** Sites that are clearly about one kind. Matched against the host and path. */
const SITE_KINDS: Array<[RegExp, PickKind]> = [
  [/(^|\.)open\.spotify\.com\/(show|episode)\//, "podcast"],
  [/(^|\.)podcasts\.apple\.com\//, "podcast"],
  [/(^|\.)open\.spotify\.com\/(album|track|playlist|artist)\//, "music"],
  [/(^|\.)(music\.apple\.com|bandcamp\.com|soundcloud\.com)\//, "music"],
  [/(^|\.)(letterboxd\.com)\/film\//, "movie"],
  [/(^|\.)(goodreads\.com\/book|openlibrary\.org\/(works|books))\//, "book"],
  [/(^|\.)(tripadvisor\.[a-z.]+|yelp\.[a-z.]+|google\.[a-z.]+\/maps|maps\.app\.goo\.gl)\//, "place"],
  [
    /(^|\.)(tesco\.com|sainsburys\.co\.uk|asda\.com|waitrose\.com|ocado\.com|groceries\.morrisons\.com|aldi\.[a-z.]+|lidl\.[a-z.]+|migros\.com\.tr|a101\.com\.tr|sokmarket\.com\.tr|carrefoursa\.com|getir\.com|walmart\.com|instacart\.com|wholefoodsmarket\.com|trader?joes\.com|kroger\.com|rewe\.de|edeka\.de|albertheijn\.nl|carrefour\.[a-z.]+)\//,
    "supermarket_product",
  ],
  [/(^|\.)(allrecipes\.com|bbcgoodfood\.com|cooking\.nytimes\.com|seriouseats\.com|bonappetit\.com|epicurious\.com|food52\.com|delish\.com|jamieoliver\.com|yemek\.com|nefisyemektarifleri\.com|refika\.com)\//, "recipe"],
  [/(^|\.)(zara\.com|hm\.com|uniqlo\.com|asos\.com|mango\.com|cos\.com|arket\.com|massimodutti\.com|nike\.com|adidas\.[a-z.]+|levi\.com|everlane\.com|lcwaikiki\.com|koton\.com|defacto\.com\.tr|beymen\.com|vakko\.com)\//, "clothing"],
  [/(^|\.)(apple\.com\/[a-z-]*\/?(iphone|ipad|mac|watch|airpods|apple-tv|homepod)|samsung\.com|bestbuy\.com|currys\.co\.uk|mediamarkt\.[a-z.]+|teknosa\.com|vatanbilgisayar\.com|bhphotovideo\.com|dyson\.[a-z.]+|sony\.[a-z.]+|bose\.[a-z.]+|logitech\.com)/, "electronics"],
];

/** The kind a page most likely describes, or null when it isn't clear. Pure; exported for tests. */
export function guessKind(ogType: string | null, pageUrl: string): PickKind | null {
  const type = ogType?.trim().toLowerCase();
  if (type) for (const [re, kind] of OG_TYPE_KINDS) if (re.test(type)) return kind;
  let hostAndPath = "";
  try {
    const u = new URL(pageUrl);
    hostAndPath = `${u.hostname.replace(/^www\./, "")}${u.pathname}`;
  } catch {
    return null;
  }
  for (const [re, kind] of SITE_KINDS) if (re.test(hostAndPath)) return kind;
  return null;
}

/** The first image named in a JSON-LD "image" value: a URL, a list, or an ImageObject. */
function ldImage(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(ldImage).find(Boolean) ?? null;
  if (value && typeof value === "object") {
    const v = value as Record<string, unknown>;
    return ldImage(v.url ?? v.contentUrl);
  }
  return null;
}

/** The ~1000px candidate of a srcset, else its largest. */
function fromSrcset(srcset: string): string | null {
  const parts = srcset
    .split(/,\s+(?=https?:|\/)/)
    .map((p) => {
      const [url, size] = p.trim().split(/\s+/);
      return { url, w: Number.parseInt(size ?? "0", 10) || 0 };
    })
    .filter((p) => p.url);
  if (!parts.length) return null;
  const fit = parts.filter((p) => p.w && p.w <= 1100).sort((a, b) => b.w - a.w)[0];
  return (fit ?? parts.sort((a, b) => b.w - a.w)[0]).url;
}

/**
 * When a page has no sharing picture: the product's picture from its structured data (JSON-LD
 * Product), an itemprop/image_src link, or the image the page preloads first (shops such as M&S
 * preload the product photo). Pure; exported for tests.
 */
export function productImage(html: string): string | null {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const nodes = (Array.isArray(data) ? data : [data]).flatMap((d) => (d && typeof d === "object" && Array.isArray((d as Record<string, unknown>)["@graph"]) ? ((d as Record<string, unknown>)["@graph"] as unknown[]) : [d]));
    for (const node of nodes) {
      const n = node as Record<string, unknown> | null;
      const type = n?.["@type"];
      if (n && (type === "Product" || (Array.isArray(type) && type.includes("Product")))) {
        const img = ldImage(n.image);
        if (img) return decode(img);
      }
    }
  }
  const attr = (tag: string, name: string) => new RegExp(`${name}=["']([^"']+)["']`, "i").exec(tag)?.[1] ?? null;
  const itemprop = /<(?:meta|img|link)[^>]+itemprop=["']image["'][^>]*>/i.exec(html)?.[0];
  if (itemprop) {
    const v = attr(itemprop, "content") ?? attr(itemprop, "src") ?? attr(itemprop, "href");
    if (v) return decode(v);
  }
  const imageSrc = /<link[^>]+rel=["']image_src["'][^>]*>/i.exec(html)?.[0];
  if (imageSrc && attr(imageSrc, "href")) return decode(attr(imageSrc, "href")!);
  const preload = /<link[^>]+rel=["']preload["'][^>]+as=["']image["'][^>]*>|<link[^>]+as=["']image["'][^>]+rel=["']preload["'][^>]*>/i.exec(html)?.[0];
  if (preload) {
    const set = attr(preload, "imagesrcset");
    const v = set ? fromSrcset(decode(set)) : attr(preload, "href");
    if (v) return decode(v);
  }
  return null;
}

/** Pull title/description/image/creator out of an HTML document. Pure; exported for tests. */
export function parsePreview(html: string, baseUrl: string): Omit<LinkPreview, "url"> {
  const head = html.slice(0, 200_000);
  const meta = (names: string[]): string | null => {
    for (const name of names) {
      const re = new RegExp(
        `<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,
        "i",
      );
      const m = re.exec(head);
      const v = m?.[1] ?? m?.[2];
      if (v && v.trim()) return decode(v).slice(0, 500);
    }
    return null;
  };
  const titleTag = /<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1];
  let image = meta(["og:image", "twitter:image"]) ?? productImage(html);
  if (image) {
    try {
      const abs = new URL(image, baseUrl);
      image = abs.protocol === "https:" ? abs.toString() : null;
    } catch {
      image = null;
    }
  }
  return {
    title: meta(["og:title", "twitter:title"]) ?? (titleTag ? decode(titleTag).slice(0, 300) : null),
    description: meta(["og:description", "description", "twitter:description"]),
    image,
    siteName: meta(["og:site_name"]),
    // Some of these tags hold profile URLs rather than names; only names are useful here.
    creator: [meta(["book:author", "books:author", "product:brand", "og:brand", "author", "article:author"])].find((v) => v && !/^https?:\/\//i.test(v))?.slice(0, 200) ?? null,
    kind: guessKind(meta(["og:type"]), baseUrl),
  };
}

/** GET with the SSRF guard on every hop; the final URL and body. */
async function fetchGuarded(rawUrl: string, want: Want, resolve?: Resolver): Promise<{ url: URL; body: string }> {
  let url = await assertPublicUrl(rawUrl, resolve);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await getOnce(url, want);
    if (res.status >= 300 && res.status < 400 && res.location) {
      url = await assertPublicUrl(new URL(res.location, url).toString(), resolve);
      continue;
    }
    if (res.status >= 400) throw new SsrfError(`The page answered ${res.status}`);
    return { url, body: res.body };
  }
  throw new SsrfError("Too many redirects");
}

/**
 * A Shopify product page's data address: /products/<handle> (also under /collections/… or a
 * locale such as /en-gb/) → the same path plus ".js". Null for any other URL.
 */
export function shopifyProductDataUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const m = /^((?:\/[a-z]{2}(?:-[a-z]{2})?)?)(?:\/collections\/[^/]+)?\/products\/([^/.?#]+)\/?$/i.exec(url.pathname);
  return m ? `${url.origin}${m[1]}/products/${m[2]}.js` : null;
}

/** The parts of a Shopify product (its .js data) a preview needs. */
export function parseShopifyProduct(body: string): Omit<LinkPreview, "url" | "siteName" | "kind"> | null {
  let p: Record<string, unknown>;
  try {
    p = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!p || typeof p.title !== "string" || typeof p.handle !== "string") return null;
  const raw = typeof p.featured_image === "string" ? p.featured_image : Array.isArray(p.images) && typeof p.images[0] === "string" ? p.images[0] : null;
  const image = raw ? (raw.startsWith("//") ? `https:${raw}` : raw) : null;
  const text = typeof p.description === "string" ? decode(p.description.replace(/<[^>]+>/g, " ")) : "";
  return {
    title: decode(p.title) || null,
    description: text ? text.slice(0, 300) : null,
    image: image?.startsWith("https://") ? image : null,
    creator: typeof p.vendor === "string" && p.vendor.trim() ? decode(p.vendor) : null,
  };
}

/**
 * The page's title, description, picture and maker. When the page refuses to be read or has no
 * picture and it is a Shopify product page (many small shops are), the shop's own product data
 * fills the gaps.
 */
export async function fetchLinkPreview(rawUrl: string, resolve?: Resolver): Promise<LinkPreview> {
  let page: LinkPreview | null = null;
  let failure: unknown = null;
  try {
    const { url, body } = await fetchGuarded(rawUrl, "html", resolve);
    page = { url: url.toString(), ...parsePreview(body, url.toString()) };
  } catch (err) {
    failure = err;
  }
  if (page?.image) return page;

  const dataUrl = shopifyProductDataUrl(page?.url ?? rawUrl);
  // Shopify answers "too many requests" (429) to a second request right after the first: pause briefly.
  if (dataUrl && failure instanceof Error && /\b429\b/.test(failure.message)) await new Promise((r) => setTimeout(r, 2000));
  const product = dataUrl ? await fetchGuarded(dataUrl, "json", resolve).then((r) => parseShopifyProduct(r.body)).catch(() => null) : null;
  if (!product) {
    if (page) return page;
    throw failure;
  }
  if (page) return { ...page, image: product.image, title: page.title ?? product.title, description: page.description ?? product.description, creator: page.creator ?? product.creator };
  return { url: rawUrl, siteName: null, kind: null, ...product };
}
