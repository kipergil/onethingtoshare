/**
 * Turning a forwarded message (WhatsApp, Instagram, a share sheet, a paste) into a
 * draft pick. Pure: no I/O. Shared by the server (which builds the draft) and the
 * client (which reads the share-target query string).
 */
import { z } from "zod";
import { keepCategories } from "./categories.js";
import type { CoverSource } from "./covers.js";
import { PICK_KINDS, isPickKind, type PickKind } from "./enums.js";
import type { LinkPreview } from "./types.js";
import { normalizeLink } from "./text.js";

export const SHARE_TEXT_MAX = 5000;

/**
 * What a share sheet, a shortcut, the paste box or a pasted/picked image sends. At least
 * one of text, url, title or image must carry something. `kind` is a hint: the section the
 * member started from. `image` is the id of an image the member just uploaded.
 */
export const shareDraftRequestSchema = z
  .object({
    text: z.string().max(SHARE_TEXT_MAX).optional(),
    url: z.string().max(2000).optional(),
    title: z.string().max(500).optional(),
    kind: z.enum(PICK_KINDS).optional(),
    image: z.string().uuid().optional(),
  })
  .refine((v) => Boolean(v.text?.trim() || v.url?.trim() || v.title?.trim() || v.image), {
    message: "Paste a message, a link or an image",
  });
export type ShareDraftRequest = z.infer<typeof shareDraftRequestSchema>;

/**
 * What Claude is allowed to say about a message. Images never come from the model; a link
 * only when it searched the web and the page was among its results (see verifiedLink).
 */
export interface MessageReading {
  /** Null when the message is about something none of the kinds fit. */
  kind: PickKind | null;
  title: string;
  creator: string | null;
  note: string | null;
  /** Categories of `kind` only (others are dropped). */
  categories: string[];
  /** Whether the shared image shows the thing itself (a usable cover), not a screenshot or something else. */
  image_is_item: boolean;
  /** The item's own page, found by web search when nothing was linked; null otherwise. */
  link_url?: string | null;
}

/** The pre-filled form the member reviews before anything is saved. */
export interface ShareDraft {
  kind: PickKind | null;
  title: string | null;
  creator: string | null;
  note: string | null;
  link_url: string | null;
  image_url: string | null;
  /** Where image_url came from when a catalogue supplied it (null: the link's own page). */
  cover_source: CoverSource | null;
  /** Suggested categories for `kind`. */
  categories: string[];
  /** Uploaded image ids to attach (the shared photo, when it shows the thing itself). */
  images: string[];
  /** Which sources contributed: the page's metadata, Claude, a web search for the link, a shared image, a catalogue cover, or only the raw text. */
  sources: Array<"page" | "ai" | "web" | "image" | "catalog" | "text">;
}

// http(s) URLs, plus bare "www." links; stops at whitespace and trailing punctuation.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const TRAILING = /[).,;:!?\]}'"»”’]+$/;

/** Every usable link in a message, normalised, in order, without duplicates. */
export function findLinks(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const match of (text ?? "").matchAll(URL_RE)) {
    const normalized = normalizeLink(match[0].replace(TRAILING, ""));
    if (normalized && !out.includes(normalized)) out.push(normalized);
  }
  return out;
}

/** The link a share is about: an explicit url first, else the first link in the text or title. */
export function pickShareLink(req: ShareDraftRequest): string | null {
  const explicit = normalizeLink(req.url);
  if (explicit) return explicit;
  return findLinks(req.text)[0] ?? findLinks(req.title)[0] ?? null;
}

/** The message with its links removed, trimmed — what the person actually wrote. */
export function messageWords(req: ShareDraftRequest): string {
  const parts = [req.title, req.text]
    .map((p) => (p ?? "").replace(URL_RE, " ").replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
  return Array.from(new Set(parts)).join("\n").trim();
}

const clip = (value: string | null | undefined, max: number): string | null => {
  const v = (value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return null;
  return v.length > max ? v.slice(0, max - 1).trimEnd() + "…" : v;
};

/**
 * Validate what the model returned. A missing title or an unknown kind throws the reading
 * away; a null kind ("none fits") is kept, and categories that don't belong to the kind are dropped — so a
 * confused reply can only ever fill less.
 */
export function cleanReading(raw: unknown): MessageReading | null {
  const parsed = z
    .object({
      kind: z.string().nullable(),
      title: z.string(),
      creator: z.string().nullable().optional(),
      note: z.string().nullable().optional(),
      categories: z.array(z.string()).nullable().optional(),
      image_is_item: z.boolean().nullable().optional(),
      link_url: z.string().nullable().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return null;
  // null means "none of the kinds fit"; any other unknown value means a garbled reply.
  if (parsed.data.kind !== null && !isPickKind(parsed.data.kind)) return null;
  const kind = parsed.data.kind;
  const title = clip(parsed.data.title, 200);
  if (!title) return null;
  return {
    kind,
    title,
    creator: clip(parsed.data.creator, 200),
    note: clip(parsed.data.note, 600),
    categories: kind ? keepCategories(kind, parsed.data.categories) : [],
    image_is_item: parsed.data.image_is_item === true,
    link_url: normalizeLink(parsed.data.link_url ?? undefined)?.startsWith("https://") ? normalizeLink(parsed.data.link_url ?? undefined) : null,
  };
}

/** The address without "www.", the fragment or a trailing slash, for comparing links. */
const linkKey = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
};

/** Search and listing pages, which say nothing about one item. */
const NOT_AN_ITEM_PAGE = /(^|\.)google\.[a-z.]+\/search|[?&](q|query|search|k)=|\/search(\/|\?|$)|(^|\.)(facebook|instagram|tiktok|x|twitter|pinterest)\.com\//i;

/**
 * The link the model proposes, kept only when it is one of the pages its web search actually
 * returned (so it can't be made up), is https, and is an item's page rather than a search page.
 */
export function verifiedLink(proposed: string | null | undefined, searchResults: string[]): string | null {
  const link = normalizeLink(proposed ?? undefined);
  if (!link?.startsWith("https://")) return null;
  const key = linkKey(link);
  if (NOT_AN_ITEM_PAGE.test(key)) return null;
  return searchResults.some((r) => linkKey(r) === key) ? link : null;
}

/** A page's picture that is the site's logo or a generic share card, not the item. */
export function looksLikeLogo(imageUrl: string): boolean {
  return /logo|og[-_]?default|og[-_]?image|sharegraphic|social[-_]?(media|share|preview)|bookmark|favicon|opengraph|placeholder|\/share\/|apple-touch-icon/i.test(imageUrl);
}

/**
 * Combine the three sources into one draft.
 * - Links and the cover image come only from the shared link and its page, never from the model.
 * - The model's reading wins for kind, title, creator and note (it cleans "Interstellar (2014) - Letterboxd").
 * - Without a reading, the page's metadata fills what it can; the note is then the person's own words.
 * - Kind: the reading's, else the section the member started from, else the page's guess.
 * - A shared image is attached when the reading says it shows the thing itself; without a
 *   reading it is attached anyway (the member can remove it).
 */
export function buildShareDraft(input: {
  link: string | null;
  preview: LinkPreview | null;
  reading: MessageReading | null;
  words: string;
  kindHint?: PickKind | null;
  image?: string | null;
}): ShareDraft {
  const { link, preview, reading, words } = input;
  const sources: ShareDraft["sources"] = [];
  if (preview) sources.push("page");
  if (reading) sources.push("ai");
  if (input.image) sources.push("image");
  if (!preview && !reading && !input.image) sources.push("text");

  const firstLine = words.split("\n")[0] ?? "";
  const kind = reading?.kind ?? input.kindHint ?? preview?.kind ?? null;
  return {
    kind,
    title: reading?.title ?? clip(preview?.title, 200) ?? (link ? null : clip(firstLine, 200)),
    creator: reading?.creator ?? clip(preview?.creator, 200),
    note: reading ? reading.note : clip(words, 600),
    link_url: link,
    image_url: preview?.image?.startsWith("https://") && !looksLikeLogo(preview.image) ? preview.image : null,
    cover_source: null,
    // Only the reading's own kind can carry its categories.
    categories: kind && reading?.kind === kind ? reading.categories : [],
    images: input.image && (!reading || reading.image_is_item) ? [input.image] : [],
    sources,
  };
}

/**
 * Whether to look a cover up for a draft: only when it knows what the thing is and has
 * no picture of its own (from the link's page or the member's photo).
 */
export function draftNeedsCover(draft: ShareDraft): draft is ShareDraft & { kind: PickKind; title: string } {
  return Boolean(draft.kind && draft.title && !draft.image_url && draft.images.length === 0);
}

/** The query a share target or shortcut opens /share with. */
export function shareParamsFromSearch(search: string): ShareDraftRequest | null {
  const params = new URLSearchParams(search);
  const req = {
    text: params.get("text")?.slice(0, SHARE_TEXT_MAX) || undefined,
    url: params.get("url")?.slice(0, 2000) || undefined,
    title: params.get("title")?.slice(0, 500) || undefined,
  };
  return shareDraftRequestSchema.safeParse(req).success ? req : null;
}
