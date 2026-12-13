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

function getOnce(url: URL): Promise<RawResponse> {
  const lib = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: guardedLookup,
        timeout: TIMEOUT_MS,
        headers: { "user-agent": "OneThingToShare-LinkPreview/1.0", accept: "text/html,application/xhtml+xml" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, contentType, body: "" });
        }
        if (!/text\/html|application\/xhtml/i.test(contentType)) {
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
  let image = meta(["og:image", "twitter:image"]);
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

export async function fetchLinkPreview(rawUrl: string, resolve?: Resolver): Promise<LinkPreview> {
  let url = await assertPublicUrl(rawUrl, resolve);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await getOnce(url);
    if (res.status >= 300 && res.status < 400 && res.location) {
      url = await assertPublicUrl(new URL(res.location, url).toString(), resolve);
      continue;
    }
    if (res.status >= 400) throw new SsrfError(`The page answered ${res.status}`);
    return { url: url.toString(), ...parsePreview(res.body, url.toString()) };
  }
  throw new SsrfError("Too many redirects");
}
