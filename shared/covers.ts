/**
 * Cover lookup: the rules that decide whether a catalogue result is the thing a member
 * shared. A wrong cover is worse than none, so every rule here errs towards "no match".
 * Pure: the server does the fetching.
 */
import { z } from "zod";
import { PICK_KINDS, type PickKind } from "./enums.js";

export const COVER_SOURCES = ["wikipedia", "open_library", "itunes", "open_food_facts"] as const;
export type CoverSource = (typeof COVER_SOURCES)[number];

export const COVER_SOURCE_LABELS: Record<CoverSource, string> = {
  wikipedia: "Wikipedia",
  open_library: "Open Library",
  itunes: "Apple",
  open_food_facts: "Open Food Facts",
};

export interface Cover {
  image_url: string;
  source: CoverSource;
}

export const coverLookupRequestSchema = z.object({
  kind: z.enum(PICK_KINDS),
  title: z.string().trim().min(1).max(200),
  creator: z.string().trim().max(200).optional().nullable(),
});
export type CoverLookupRequest = z.infer<typeof coverLookupRequestSchema>;

/** Types with no catalogue worth asking: a service's or a garment's picture would be a guess. */
export function kindHasCatalog(kind: PickKind): boolean {
  return kind !== "service" && kind !== "clothing";
}

/** "Amélie (2001 film)" → "amelie": no accents, no brackets, no punctuation, single spaces. */
export function normalizeTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** The title before a subtitle: "Dune: Part Two" → "dune"; "The Bear, Season 2" → "the bear". */
function mainTitle(value: string): string {
  const cut = value.split(/:|\s[-–—]\s|,\s*season\s+\d+/i)[0] ?? value;
  return normalizeTitle(cut);
}

/**
 * Same title: equal once normalised, or equal once both drop a subtitle. Never a mere
 * overlap — "The Bear" must not match "The Polar Bear Family & Me".
 */
export function titleMatches(query: string, candidate: string): boolean {
  const q = normalizeTitle(query);
  const c = normalizeTitle(candidate);
  if (!q || !c) return false;
  if (q === c) return true;
  const qm = mainTitle(query);
  const cm = mainTitle(candidate);
  return Boolean(qm) && (qm === cm || qm === c || q === cm);
}

const STOP = new Set(["the", "and", "of", "by", "von", "van", "de", "der", "la", "le", "el", "dr", "mr", "mrs", "ms"]);

function nameWords(value: string): string[] {
  return normalizeTitle(value)
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

/**
 * Same maker: when both sides name one, they must share a name word ("Nolan" in
 * "Christopher Nolan" and "Nolan, Christopher"). When either side is silent, it passes.
 */
export function creatorMatches(query: string | null | undefined, candidate: string | null | undefined): boolean {
  const q = nameWords(query ?? "");
  const c = nameWords(candidate ?? "");
  if (q.length === 0 || c.length === 0) return true;
  return q.some((w) => c.includes(w));
}

/** "pecans" → "pecan", "tomatoes" → "tomato": plurals don't block a product match. */
const singular = (w: string) => (w.length > 4 && w.endsWith("es") && !w.endsWith("ses") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/**
 * Products: every word of the shared name appears in the catalogue's name, plurals aside
 * ("granola" ⊂ "Crunchy Granola Honey"; "Waitrose Roasted Pecans" ⊂ "Waitrose roasted and salted pecan nuts").
 */
export function productNameMatches(query: string, candidate: string): boolean {
  const q = nameWords(query).map(singular);
  const c = new Set(normalizeTitle(candidate).split(" ").map(singular));
  return q.length > 0 && q.every((w) => c.has(w));
}

/** Products: when a brand was shared, the catalogue must carry it ("xx:Migros" counts). */
export function brandMatches(query: string | null | undefined, brands: string[]): boolean {
  const q = normalizeTitle(query ?? "");
  if (!q) return true;
  return brands.some((b) => {
    const n = normalizeTitle(b.replace(/^[a-z]{2}:/i, ""));
    return n === q || n.split(" ").includes(q) || q.split(" ").includes(n);
  });
}

/** What a Wikipedia article's short description must mention to count as this kind. */
export const WIKI_KIND_WORDS: Partial<Record<PickKind, RegExp>> = {
  movie: /\b(film|movie)\b/i,
  series: /\b(television|tv|series|miniseries|sitcom|anime|web series)\b/i,
  book: /\b(novel|book|memoir|novella|non-fiction|nonfiction|comic|manga|graphic novel|poetry|collection)\b/i,
  music: /\b(album|song|single|ep|band|singer|rapper|musician|composer|duo|group|soundtrack)\b/i,
  podcast: /\bpodcast\b/i,
  recipe: /\b(dish|food|cuisine|soup|stew|salad|dessert|bread|cake|pastry|pie|sauce|dumpling|kebab|meze|porridge|beverage|drink|cocktail|snack|sweet|confection|casserole|curry|noodle|pasta|rice)\b/i,
  electronics: /\b(smartphone|phone|laptop|notebook|computer|tablet|headphones|earbuds|earphones|speaker|camera|console|smartwatch|watch|e-reader|television|projector|drone|vacuum|appliance|device|keyboard|mouse|monitor|router|kindle|ipad|iphone|airpods)\b/i,
  place: /\b(restaurant|cafe|café|bar|bakery|park|museum|gallery|hotel|beach|market|bazaar|building|bridge|square|neighbourhood|neighborhood|district|island|lake|mountain|church|mosque|palace|castle|garden|street|town|city|village|landmark|monument|tower|library|theatre|theater|stadium|zoo)\b/i,
};

/** Wikipedia's search hint: "Past Lives" alone finds the disambiguation page first. */
export const WIKI_SEARCH_HINT: Partial<Record<PickKind, string>> = {
  movie: "film",
  series: "TV series",
  book: "book",
  music: "",
  podcast: "podcast",
  place: "",
  recipe: "dish",
  electronics: "",
};

/** Accept a Wikipedia article: right title, right kind, and the maker if the description names one. */
export function wikiArticleMatches(
  query: { kind: PickKind; title: string; creator?: string | null },
  article: { title: string; description?: string | null },
): boolean {
  const words = WIKI_KIND_WORDS[query.kind];
  if (!words || !article.description || !words.test(article.description)) return false;
  if (/disambiguation|topics referred to/i.test(article.description)) return false;
  if (!titleMatches(query.title, article.title)) return false;
  // "2014 film by Christopher Nolan": a named maker must agree.
  const by = /\bby\s+(.+)$/i.exec(article.description)?.[1];
  return by ? creatorMatches(query.creator, by) : true;
}

/** Apple artwork comes as 100×100; the same path serves any size. */
export function largerArtwork(url: string, size = 600): string {
  return url.replace(/\/\d+x\d+(bb|cc)?\.(jpg|png|webp)$/i, `/${size}x${size}bb.jpg`);
}

/** Wikipedia's lead image is sometimes a logo, flag or map: never a cover. */
export function isUsableWikiImage(url: string): boolean {
  const file = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
  return !/logo|icon|flag[_ ]of|coat[_ ]of[_ ]arms|seal[_ ]of|locator|map\b|wordmark|\.svg/i.test(file);
}

/** Protocol-relative and http links are turned into https; anything else is refused. */
export function httpsImage(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = url.startsWith("//") ? `https:${url}` : url.replace(/^http:\/\//i, "https://");
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== "https:") return null;
    for (const key of [...parsed.searchParams.keys()]) if (key.startsWith("utm_")) parsed.searchParams.delete(key);
    return parsed.toString();
  } catch {
    return null;
  }
}
