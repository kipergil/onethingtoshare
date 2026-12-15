/**
 * Search that works the same for English and Turkish: text is lowercased the Turkish way and
 * reduced to plain letters (ı/İ→i, ş→s, ç→c, ğ→g, ö→o, ü→u; other accents dropped), so
 * "sucugu", "Sucuğu" and "SUCUĞU" all match. Each pick stores this folded text (`search_text`):
 * its title, maker, note, their translations, and its tags in English and Turkish.
 */
import { categoryLabel } from "./categories.js";
import { CATEGORY_LABELS_TR } from "./categories-tr.js";
import { isPickKind } from "./enums.js";

const PLAIN: Record<string, string> = { ı: "i", ş: "s", ç: "c", ğ: "g", ö: "o", ü: "u", ß: "ss", æ: "ae", ø: "o", œ: "oe" };

/** Lowercase (Turkish rules for I/İ), plain letters, single spaces. */
export function foldText(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .toLocaleLowerCase("tr")
    .replace(/[ışçğöüßæøœ]/g, (c) => PLAIN[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The fields a pick's search text is made from: changing one rewrites it. */
export const SEARCHED_FIELDS = ["kind", "title", "creator", "note", "categories", "title_tr", "note_tr", "title_en", "note_en"] as const;

/** The words of a search, folded; each must be found for a pick to match. */
export const searchWords = (q: string): string[] => foldText(q).split(" ").filter(Boolean).slice(0, 8);

export interface SearchSource {
  kind: string;
  title: string;
  creator?: string | null;
  note?: string | null;
  title_tr?: string | null;
  note_tr?: string | null;
  title_en?: string | null;
  note_en?: string | null;
  /** Stored as an array (Directus csv) or a comma-separated string. */
  categories?: readonly string[] | string | null;
}

/** The folded text a pick is searched by. */
export function searchTextOf(p: SearchSource): string {
  const tags = typeof p.categories === "string" ? p.categories.split(",") : (p.categories ?? []);
  const tagNames = tags
    .map((t) => t.trim())
    .filter(Boolean)
    .flatMap((t) => [isPickKind(p.kind) ? categoryLabel(p.kind, t) : t, CATEGORY_LABELS_TR[t] ?? ""]);
  return foldText([p.title, p.creator, p.note, p.title_tr, p.note_tr, p.title_en, p.note_en, ...tagNames].filter(Boolean).join(" · "));
}
