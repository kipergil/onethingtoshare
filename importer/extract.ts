/**
 * Finding recommended items in anonymised chat messages with Claude.
 *
 * Only scrubbed text and per-run speaker codes ("M1") are sent; nothing returned names a member.
 * The reply is re-checked here: kinds, categories and links are validated, a link is kept only
 * when it appears character for character in one of the messages the item came from.
 */
import Anthropic from "@anthropic-ai/sdk";
import { categoryValues, keepCategories } from "../shared/categories.js";
import { normalizeTitle } from "../shared/covers.js";
import { PICK_KINDS, isPickKind, type PickKind } from "../shared/enums.js";
import type { ChatMessage } from "./chat.js";

export interface Found {
  kind: PickKind;
  title: string;
  creator: string | null;
  categories: string[];
  link: string | null;
  note: string;
  /** 1 a passing mention, 2 a clear recommendation, 3 praised enthusiastically or by several people. */
  strength: 1 | 2 | 3;
  /** Distinct messages that recommend it. */
  mentions: number;
}

export const CHUNK_CHARS = 30_000;
const CONTEXT_MESSAGES = 20;

const line = (m: ChatMessage, i: number) => `#${i} ${m.at.slice(0, 10)} ${m.sender}: ${m.text.replace(/\n+/g, " / ")}`;

/** Slices of about CHUNK_CHARS, each with the previous messages as read-only context. */
export function chunkMessages(messages: ChatMessage[], context: ChatMessage[] = []): Array<{ text: string; ids: Map<number, ChatMessage> }> {
  const all = [...context, ...messages];
  const offset = context.length;
  const out: Array<{ text: string; ids: Map<number, ChatMessage> }> = [];
  let start = offset;
  while (start < all.length) {
    let end = start;
    let size = 0;
    while (end < all.length && (size < CHUNK_CHARS || end === start)) size += line(all[end], end).length + 1, end++;
    const ctx = all.slice(Math.max(0, start - CONTEXT_MESSAGES), start).map((m, j) => line(m, Math.max(0, start - CONTEXT_MESSAGES) + j));
    const ids = new Map<number, ChatMessage>();
    for (let i = start; i < end; i++) ids.set(i, all[i]);
    const body = all.slice(start, end).map((m, j) => line(m, start + j));
    out.push({ text: (ctx.length ? `EARLIER CONTEXT (do not extract from these):\n${ctx.join("\n")}\n\n` : "") + `MESSAGES:\n${body.join("\n")}`, ids });
    start = end;
  }
  return out;
}

export const SYSTEM = `You read part of a Turkish-language WhatsApp group of people living in the UK who share food, shops, products and tips. Find the concrete things members RECOMMEND that would make good entries in "One Thing to Share", an app where people post the one thing they'd tell a friend about.

Each line is "#<id> <date> <speaker code>: <text>". Speaker codes are anonymous. Lines under "EARLIER CONTEXT" were handled before: use them only to understand replies; never return an item recommended only there.

Return an item only when a member clearly recommends or praises a specific, identifiable thing, or names it in answer to someone asking for a recommendation. Skip: unanswered questions, complaints and negative reviews, generic advice, news, politics, government/visa/tax pages, jokes, group invites, private items for sale, members advertising their own business, supermarket chains as a whole (Lidl, Tesco), generic foods with no brand or source, home cooking with no business behind it, and anything too vague to look up.

Kinds (use exactly these): ${PICK_KINDS.join(", ")}.
- place: restaurants, cafés, bakeries, butchers, markets, physical shops, attractions. creator = area and town ("Green Lanes, London").
- supermarket_product: a specific product (brand + product). creator = brand.
- recipe: a specific dish's recipe from a link or written out. creator = the source (website, channel, or "Shared in chat").
- service: online shops, delivery services, apps, tradespeople's businesses. creator = company.
- electronics: appliances and gadgets. creator = brand.
- movie, series, book, music, podcast, clothing as usual (director, author, artist, host, brand).

Categories (1-3, only from the item's kind):
${PICK_KINDS.map((k) => `${k}: ${categoryValues(k).join(", ")}`).join("\n")}

For each item:
- kind, title (its proper name in its original language, tidy capitalisation, max 80 characters; a recipe's dish name), creator or null, categories
- link: the exact URL from a message about this item, copied character for character, or null. Never invent or edit a URL.
- note: 1-2 sentences in English, max 260 characters, saying why it's worth it, like a friend's tip. No names, speaker codes, "members say", or prices that will date.
- strength: 1 passing mention, 2 clear recommendation, 3 praised enthusiastically or by several people
- ids: the ids of the messages that recommend it

Return each item once with all its ids, and an empty list when nothing qualifies.`;

export const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "creator", "categories", "link", "note", "strength", "ids"],
        properties: {
          kind: { type: "string", enum: [...PICK_KINDS] },
          title: { type: "string" },
          creator: { type: ["string", "null"] },
          categories: { type: "array", items: { type: "string" } },
          link: { type: ["string", "null"] },
          note: { type: "string" },
          strength: { type: "integer", enum: [1, 2, 3] },
          ids: { type: "array", items: { type: "integer" } },
        },
      },
    },
  },
} as const;

const URLS = /\bhttps?:\/\/[^\s<>"']+/gi;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** One raw item from the model, checked: null when it can't be used. */
export function checkItem(raw: unknown, ids: Map<number, ChatMessage>): Found | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.kind !== "string" || !isPickKind(r.kind)) return null;
  const title = typeof r.title === "string" ? r.title.replace(/\s+/g, " ").trim() : "";
  if (title.length < 2) return null;
  const sources = (Array.isArray(r.ids) ? r.ids : []).filter((i): i is number => typeof i === "number" && ids.has(i));
  if (!sources.length) return null;
  // A link is kept only when one of its own messages contains it exactly.
  const said = new Set(sources.flatMap((i) => ids.get(i)!.text.match(URLS) ?? []));
  const link = typeof r.link === "string" && said.has(r.link) && r.link.startsWith("https://") ? r.link : null;
  const strength = r.strength === 3 ? 3 : r.strength === 2 ? 2 : 1;
  const creator = typeof r.creator === "string" && r.creator.trim() ? clip(r.creator.trim(), 80) : null;
  return {
    kind: r.kind,
    title: clip(title, 80),
    creator,
    categories: keepCategories(r.kind, Array.isArray(r.categories) ? r.categories.filter((c): c is string => typeof c === "string") : []).slice(0, 3),
    link,
    note: clip(typeof r.note === "string" ? r.note.trim() : "", 280),
    strength,
    mentions: new Set(sources).size,
  };
}

export const itemKey = (f: { kind: string; title: string }) => `${f.kind}\u0000${normalizeTitle(f.title)}`;

/** The same item found in several chunks becomes one: mentions add up, the strongest reading wins. */
export function mergeFound(items: Found[]): Found[] {
  const byKey = new Map<string, Found>();
  const byLink = new Map<string, string>();
  for (const item of items) {
    const k = (item.link && byLink.get(item.link)) || itemKey(item);
    const prev = byKey.get(k);
    if (!prev) {
      byKey.set(k, { ...item });
    } else {
      const best = item.strength > prev.strength ? item : prev;
      byKey.set(k, {
        ...best,
        link: prev.link ?? item.link,
        creator: prev.creator ?? item.creator,
        categories: prev.categories.length ? prev.categories : item.categories,
        note: best.note || prev.note || item.note,
        strength: Math.max(prev.strength, item.strength) as Found["strength"],
        mentions: prev.mentions + item.mentions,
      });
    }
    const merged = byKey.get(k)!;
    if (merged.link) byLink.set(merged.link, k);
  }
  return [...byKey.values()];
}

/** Worth posting: a clear recommendation, or mentioned more than once (the rule used for the first import). */
export const isWorthPosting = (f: Found) => f.strength >= 2 || f.mentions >= 2;

export type ChunkReader = (text: string) => Promise<unknown[]>;

export function createChunkReader(apiKey: string): ChunkReader {
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 300_000 });
  return async (text) => {
    const stream = client.beta.messages.stream({
      model: "claude-opus-5-5",
      max_tokens: 32_000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user", content: text }],
    });
    const m = await stream.finalMessage();
    if (m.stop_reason !== "end_turn") throw new Error(`Extraction stopped: ${m.stop_reason}`);
    const body = m.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const parsed = JSON.parse(body) as { items?: unknown[] };
    return Array.isArray(parsed.items) ? parsed.items : [];
  };
}

/** Every recommended item in the new messages, checked and merged. */
export async function extractItems(messages: ChatMessage[], context: ChatMessage[], read: ChunkReader): Promise<Found[]> {
  const found: Found[] = [];
  for (const chunk of chunkMessages(messages, context)) {
    for (const raw of await read(chunk.text)) {
      const item = checkItem(raw, chunk.ids);
      if (item) found.push(item);
    }
  }
  return mergeFound(found);
}
