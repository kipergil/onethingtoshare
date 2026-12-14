/**
 * Well-known UK supermarkets, and how to tell for sure that a supermarket product comes from one.
 * Used by the on-demand data fixer (directus/src/fixers/store-covers.ts) to give products with no
 * picture their supermarket's logo, and to fill an empty "Brand" for supermarket own-label items.
 * Pure: no I/O.
 */

export interface Store {
  key: string;
  /** Shown as the brand when filled in. */
  name: string;
  /** Lower-case names matched as whole words in titles and notes. Empty: only the brand field or link decides. */
  aliases: readonly string[];
  /** Link hosts that belong to the store (a subdomain counts too). */
  domains: readonly string[];
}

export const STORES: readonly Store[] = [
  { key: "tesco", name: "Tesco", aliases: ["tesco"], domains: ["tesco.com"] },
  { key: "sainsburys", name: "Sainsbury's", aliases: ["sainsbury's", "sainsburys", "sainsbury"], domains: ["sainsburys.co.uk"] },
  { key: "asda", name: "Asda", aliases: ["asda"], domains: ["asda.com"] },
  { key: "morrisons", name: "Morrisons", aliases: ["morrisons"], domains: ["morrisons.com"] },
  { key: "waitrose", name: "Waitrose", aliases: ["waitrose"], domains: ["waitrose.com"] },
  { key: "ms", name: "M&S", aliases: ["m&s", "marks & spencer", "marks and spencer", "marks&spencer"], domains: ["marksandspencer.com"] },
  { key: "lidl", name: "Lidl", aliases: ["lidl"], domains: ["lidl.co.uk", "lidl-ni.co.uk", "lidl.com"] },
  { key: "aldi", name: "Aldi", aliases: ["aldi"], domains: ["aldi.co.uk"] },
  { key: "coop", name: "Co-op", aliases: ["co-op"], domains: ["coop.co.uk"] },
  // "Iceland" is also a country: only the brand field or the store's own site decides.
  { key: "iceland", name: "Iceland", aliases: [], domains: ["iceland.co.uk"] },
  { key: "ocado", name: "Ocado", aliases: ["ocado"], domains: ["ocado.com"] },
  { key: "costco", name: "Costco", aliases: ["costco", "kirkland signature", "kirkland"], domains: ["costco.co.uk", "costco.com"] },
  { key: "wholefoods", name: "Whole Foods", aliases: ["whole foods"], domains: ["wholefoodsmarket.co.uk", "wholefoodsmarket.com"] },
];

/** Logos are served by the app itself, from client/public/store-logos/<key>.png. */
export const STORE_LOGO_PATH = "/store-logos/";

export function storeLogoUrl(store: Store, origin: string): string {
  return `${origin.replace(/\/+$/, "")}${STORE_LOGO_PATH}${store.key}.png`;
}

/** A store logo stands in for a missing picture: it doesn't count as a picture of the item. */
export function isStoreLogo(url: string | null | undefined): boolean {
  return typeof url === "string" && url.includes(STORE_LOGO_PATH);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Letters on either side mean another word ("Aldi" in "Aldington"); an apostrophe does not ("Lidl's").
const wordRe = (alias: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(alias)}(?![\\p{L}\\p{N}])`, "iu");
const MATCHERS = STORES.map((s) => ({ store: s, res: s.aliases.map(wordRe) }));

/** The stores named in a text, each once. */
export function storesIn(text: string | null | undefined): Store[] {
  if (!text) return [];
  return MATCHERS.filter(({ res }) => res.some((re) => re.test(text))).map(({ store }) => store);
}

/** The store whose site a link is on. */
export function storeOfLink(url: string | null | undefined): Store | null {
  if (!url) return null;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return STORES.find((s) => s.domains.some((d) => host === d || host.endsWith(`.${d}`))) ?? null;
}

/** The brand field names a store: "Lidl", "Sainsbury's Taste the Difference", "M&S Food". */
export function storeOfBrand(brand: string | null | undefined): Store | null {
  const b = (brand ?? "").trim().toLowerCase();
  if (!b) return null;
  return STORES.find((s) => [s.name.toLowerCase(), ...s.aliases].some((a) => b === a || b.startsWith(`${a} `))) ?? null;
}

// "better than Tesco's", "unlike the M&S one": a comparison, not where it's from.
// "sometimes Ocado", "maybe at Aldi": a guess, not certain.
const COMPARISON = /\b(than|unlike|instead of|vs\.?|versus|compared (to|with)|rather than|cheaper|better|sometimes|occasionally|maybe|perhaps|might|may)\b[^.!?]{0,30}$/i;

/** Every store named in a note where the mention isn't a comparison with another store. */
function storesNamedAsSource(note: string): Store[] {
  return MATCHERS.filter(({ res }) =>
    res.some((re) => {
      const m = re.exec(note);
      return m ? !COMPARISON.test(note.slice(0, m.index)) : false;
    }),
  ).map(({ store }) => store);
}

export type StoreSource = "brand" | "link" | "title" | "note";

export interface StoreInput {
  title: string;
  creator?: string | null;
  note?: string | null;
  link_url?: string | null;
}

/**
 * Which supermarket a product certainly comes from, or null when it isn't certain. In order:
 * the brand field names a store; the link is on a store's site; the title names exactly one store;
 * the note names exactly one store (and not as a comparison) while the title names none.
 */
export function detectStore(p: StoreInput): { store: Store; source: StoreSource } | null {
  const brand = storeOfBrand(p.creator);
  if (brand) return { store: brand, source: "brand" };
  const link = storeOfLink(p.link_url);
  if (link) return { store: link, source: "link" };
  const inTitle = storesIn(p.title);
  if (inTitle.length === 1) return { store: inTitle[0], source: "title" };
  if (inTitle.length > 1) return null;
  const inNote = p.note ? storesNamedAsSource(p.note) : [];
  // A note that names two stores ("Lidl or Aldi") is not certain.
  if (inNote.length === 1) return { store: inNote[0], source: "note" };
  return null;
}

export interface StoreFixInput extends StoreInput {
  image_url?: string | null;
  images?: readonly string[] | null;
}

/**
 * What the fixer changes on one supermarket product, filling gaps only:
 * - image_url: the store's logo, when the product has no picture at all;
 * - creator: the store's name, when the brand is empty and the title names that store (own label,
 *   e.g. "Waitrose Roasted Pecans"). A store found only from the link or note is where it's sold,
 *   not necessarily its brand, so the brand is left alone then.
 */
export function storeFix(p: StoreFixInput, origin: string): { store: Store; source: StoreSource; patch: { image_url?: string; creator?: string } } | null {
  const found = detectStore(p);
  if (!found) return null;
  const patch: { image_url?: string; creator?: string } = {};
  const hasPicture = Boolean(p.image_url?.trim()) || (Array.isArray(p.images) && p.images.length > 0);
  if (!hasPicture) patch.image_url = storeLogoUrl(found.store, origin);
  if (!p.creator?.trim() && storesIn(p.title).some((s) => s.key === found.store.key)) patch.creator = found.store.name;
  return Object.keys(patch).length ? { ...found, patch } : null;
}
