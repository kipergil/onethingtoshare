import http from "node:http";
import https from "node:https";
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

/** Pull title/description/image out of an HTML document. Pure; exported for tests. */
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
