import { PICK_KIND_LABELS, type PickKind } from "./enums.js";

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
const USERNAME_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

const TURKISH_MAP: Record<string, string> = { ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g", ç: "c", Ç: "c", ö: "o", Ö: "o", ü: "u", Ü: "u" };

/** Turn any human text into a username-shaped slug. Never returns an empty string. */
export function slugifyUsername(input: string | null | undefined, fallback = "member"): string {
  const base = (input ?? "")
    .replace(/[ıİşŞğĞçÇöÖüÜ]/g, (c) => TURKISH_MAP[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, USERNAME_MAX)
    .replace(/-+$/g, "");
  if (base.length >= USERNAME_MIN) return base;
  const padded = (base + "-" + fallback).replace(/^-+/, "");
  return padded.slice(0, USERNAME_MAX);
}

export function isValidUsername(value: string): boolean {
  return value.length >= USERNAME_MIN && value.length <= USERNAME_MAX && USERNAME_RE.test(value);
}

/**
 * Normalise a link a member typed: trims, adds https:// when no scheme was given,
 * and refuses anything that is not http(s). Returns null for unusable input.
 */
export function normalizeLink(input: string | null | undefined): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
  if (url.username || url.password) return null;
  return url.toString();
}

/** "A film, a book and a place" — the headline above a member's picks. */
export function kindsHeadline(kinds: PickKind[]): string {
  const unique = Array.from(new Set(kinds));
  if (unique.length === 0) return "Nothing shared yet";
  const parts = unique.map((k) => {
    const noun = PICK_KIND_LABELS[k].noun;
    return `${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun}`;
  });
  const sentence =
    parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** Two-digit ordinal used on cards: 1 -> "01". */
export function ordinal(n: number): string {
  return String(n).padStart(2, "0");
}
