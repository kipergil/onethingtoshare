/** The site's public name and address: one place for the search, share and canonical tags. */
export const SITE_NAME = "Oburpedia";
export const SITE_URL = "https://www.oburpedia.xyz";

/** The one address a page should be indexed under: this site's host, the path only, no query or trailing slash. */
export function canonicalUrl(path: string): string {
  const clean = (path.split(/[?#]/)[0] || "/").replace(/\/+$/, "");
  return `${SITE_URL}${clean || "/"}`;
}
