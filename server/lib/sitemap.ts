/**
 * sitemap.xml and robots.txt, as pure functions: the route gathers the paths, these write the text.
 * Only public pages go in; account, editing and API paths are kept out of the index.
 */

export interface SitemapEntry {
  /** Path from the site root, starting with "/". */
  path: string;
  /** When the page last changed, as stored (any date Date can parse); left out when unknown or invalid. */
  lastmod?: string | null;
}

/** Pages anyone can open, besides each kind, collection and pick. */
export const STATIC_PATHS = [
  "/",
  "/discover",
  "/collections",
  "/how-it-works",
  "/projects",
  "/share-help",
] as const;

/** Signed-in, editing and machine paths: no use in search results. */
export const PRIVATE_PATHS = [
  "/api/",
  "/me",
  "/favorites",
  "/new",
  "/share",
  "/settings",
  "/feed-settings",
  "/review",
  "/sign-in",
  "/sign-up",
  "/search",
  "/picks/",
] as const;

const escapeXml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function sitemapXml(base: string, entries: SitemapEntry[]): string {
  const root = base.replace(/\/+$/, "");
  const urls = entries.map(({ path, lastmod }) => {
    const date = isoDate(lastmod);
    return `  <url><loc>${escapeXml(root + path)}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export function robotsTxt(base: string): string {
  const root = base.replace(/\/+$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`),
    "",
    `Sitemap: ${root}/sitemap.xml`,
    "",
  ].join("\n");
}
