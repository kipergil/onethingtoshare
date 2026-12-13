/**
 * Finds a cover picture for a shared thing in free public catalogues: Wikipedia, Open
 * Library, Apple's search API and Open Food Facts. The hosts are fixed and every query
 * value is URL-encoded, so no member-supplied address is ever fetched.
 *
 * Each catalogue answer goes through the matching rules in shared/covers.ts; a near miss
 * is dropped. A failing catalogue only means the next one is asked.
 */
import {
  brandMatches,
  creatorMatches,
  httpsImage,
  isUsableWikiImage,
  kindHasCatalog,
  largerArtwork,
  productNameMatches,
  titleMatches,
  WIKI_SEARCH_HINT,
  wikiArticleMatches,
  type Cover,
  type CoverLookupRequest,
} from "../../shared/covers.js";
import type { PickKind } from "../../shared/enums.js";

export type FetchJson = (url: string) => Promise<unknown>;
export type CoverFinder = (query: CoverLookupRequest) => Promise<Cover | null>;

const USER_AGENT = "OneThingToShare/1.0 (cover lookup)";
const TIMEOUT_MS = 4000;

export const defaultFetchJson: FetchJson = async (url) => {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
};

type Provider = (q: CoverLookupRequest, fetchJson: FetchJson) => Promise<Cover | null>;
type Json = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): Json[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Json[]) : []);

/* ------------------------------------------------------------ Wikipedia -- */

const wikipedia: Provider = async (q, fetchJson) => {
  const hint = WIKI_SEARCH_HINT[q.kind];
  if (hint === undefined) return null;
  const term = [q.title, hint].filter(Boolean).join(" ");
  const search = (await fetchJson(
    `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(term)}&limit=5`,
  )) as Json;
  const article = list(search.pages).find((p) =>
    wikiArticleMatches(q, { title: str(p.title), description: str(p.description) }),
  );
  if (!article) return null;
  // Search results leave out film posters and album sleeves; the summary carries them.
  const summary = (await fetchJson(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(str(article.key))}`,
  )) as Json;
  const original = summary.originalimage as Json | undefined;
  const thumb = summary.thumbnail as Json | undefined;
  const pick = original && Number(original.width) <= 1600 ? original : thumb;
  const url = httpsImage(str(pick?.source));
  return url && isUsableWikiImage(url) ? { image_url: url, source: "wikipedia" } : null;
};

/* --------------------------------------------------------- Open Library -- */

const openLibrary: Provider = async (q, fetchJson) => {
  const params = new URLSearchParams({ title: q.title, limit: "5", fields: "title,author_name,cover_i" });
  if (q.creator) params.set("author", q.creator);
  const data = (await fetchJson(`https://openlibrary.org/search.json?${params}`)) as Json;
  const book = list(data.docs).find(
    (d) =>
      typeof d.cover_i === "number" &&
      titleMatches(q.title, str(d.title)) &&
      creatorMatches(q.creator, (Array.isArray(d.author_name) ? d.author_name : []).join(" ")),
  );
  return book ? { image_url: `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg`, source: "open_library" } : null;
};

/* --------------------------------------------------------------- Apple -- */

const ITUNES: Partial<Record<PickKind, Array<{ media: string; entity: string; title: string }>>> = {
  movie: [{ media: "movie", entity: "movie", title: "trackName" }],
  series: [{ media: "tvShow", entity: "tvSeason", title: "collectionName" }],
  music: [
    { media: "music", entity: "album", title: "collectionName" },
    { media: "music", entity: "song", title: "trackName" },
  ],
  podcast: [{ media: "podcast", entity: "podcast", title: "collectionName" }],
};

const itunes: Provider = async (q, fetchJson) => {
  for (const s of ITUNES[q.kind] ?? []) {
    const term = [q.title, q.creator].filter(Boolean).join(" ");
    const params = new URLSearchParams({ term, media: s.media, entity: s.entity, limit: "10" });
    const data = (await fetchJson(`https://itunes.apple.com/search?${params}`)) as Json;
    const hit = list(data.results).find(
      (r) => titleMatches(q.title, str(r[s.title])) && creatorMatches(q.creator, str(r.artistName)),
    );
    const art = hit ? httpsImage(str(hit.artworkUrl600) || largerArtwork(str(hit.artworkUrl100))) : null;
    if (art) return { image_url: art, source: "itunes" };
  }
  return null;
};

/* ------------------------------------------------------ Open Food Facts -- */

const openFoodFacts: Provider = async (q, fetchJson) => {
  const params = new URLSearchParams({
    q: [q.title, q.creator].filter(Boolean).join(" "),
    page_size: "10",
    fields: "product_name,brands,image_front_url",
  });
  const data = (await fetchJson(`https://search.openfoodfacts.org/search?${params}`)) as Json;
  const product = list(data.hits).find(
    (h) =>
      productNameMatches(q.title, str(h.product_name)) &&
      brandMatches(q.creator, Array.isArray(h.brands) ? h.brands.map(String) : str(h.brands).split(",")),
  );
  const url = httpsImage(str(product?.image_front_url));
  return url ? { image_url: url, source: "open_food_facts" } : null;
};

/** Which catalogues to ask, best first, for each kind. */
export const COVER_PROVIDERS: Record<PickKind, Array<[string, Provider]>> = {
  movie: [["wikipedia", wikipedia], ["itunes", itunes]],
  series: [["wikipedia", wikipedia], ["itunes", itunes]],
  book: [["open_library", openLibrary], ["wikipedia", wikipedia]],
  music: [["itunes", itunes], ["wikipedia", wikipedia]],
  podcast: [["itunes", itunes], ["wikipedia", wikipedia]],
  place: [["wikipedia", wikipedia]],
  service: [],
  supermarket_product: [["open_food_facts", openFoodFacts]],
  clothing: [],
  recipe: [["wikipedia", wikipedia]],
  electronics: [["wikipedia", wikipedia]],
};

export function createCoverFinder(
  fetchJson: FetchJson = defaultFetchJson,
  log: (msg: string, err: unknown) => void = (msg, err) => console.warn(msg, err instanceof Error ? err.message : err),
): CoverFinder {
  return async (query) => {
    if (!kindHasCatalog(query.kind)) return null;
    for (const [name, provider] of COVER_PROVIDERS[query.kind]) {
      try {
        const cover = await provider(query, fetchJson);
        if (cover) return cover;
      } catch (err) {
        log(`[covers] ${name} failed`, err);
      }
    }
    return null;
  };
}
