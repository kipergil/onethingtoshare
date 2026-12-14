/**
 * Filling in a found item's link and cover before it's posted.
 *
 * - A link someone shared wins; its page's picture becomes the cover unless it looks like a logo.
 * - Without one, a web search may find the item's page; the link is kept only when it is one of
 *   the pages the search returned (verifiedLink). Places get a Google Maps search instead, and
 *   anything still without a link gets a Google search on its name.
 * - Without a picture, the free catalogues are tried (the same ones the app uses).
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Cover } from "../shared/covers.js";
import { kindHasCatalog } from "../shared/covers.js";
import { PICK_KIND_LABELS, type PickKind } from "../shared/enums.js";
import { looksLikeLogo, verifiedLink } from "../shared/share.js";
import type { LinkPreview } from "../shared/types.js";
import type { Found } from "./extract.js";

export interface Enriched extends Found {
  image_url: string | null;
  /** Where the link came from: "chat", "web", "search" (a Google or Maps search link). */
  link_source: "chat" | "web" | "search";
}

export interface EnrichDeps {
  preview: (url: string) => Promise<LinkPreview | null>;
  findPage: (item: Found) => Promise<string | null>;
  findCover: (query: { kind: PickKind; title: string; creator: string | null }) => Promise<Cover | null>;
}

const words = (f: Found) => [f.title, f.creator].filter(Boolean).join(" ");

/** A search link to fall back on: Google Maps for places, Google for everything else. */
export function searchLink(f: Found): string {
  const q = encodeURIComponent(words(f));
  return f.kind === "place" ? `https://www.google.com/maps/search/?api=1&query=${q}` : `https://www.google.com/search?q=${q}`;
}

export async function enrich(item: Found, deps: EnrichDeps): Promise<Enriched> {
  let link = item.link;
  let source: Enriched["link_source"] = "chat";
  if (!link && item.kind !== "place") {
    link = await deps.findPage(item).catch(() => null);
    source = "web";
  }

  let image: string | null = null;
  if (link) {
    const page = await deps.preview(link).catch(() => null);
    if (page?.image && !looksLikeLogo(page.image)) image = page.image;
  }
  if (!image && kindHasCatalog(item.kind)) {
    image = (await deps.findCover({ kind: item.kind, title: item.title, creator: item.creator }).catch(() => null))?.image_url ?? null;
  }
  if (!link) {
    link = searchLink(item);
    source = "search";
  }
  return { ...item, link, link_source: source, image_url: image };
}

const PAGE_PREFERENCE: Partial<Record<PickKind, string>> = {
  supermarket_product: "the product's own page at a UK retailer that sells it (Tesco, Sainsbury's, Waitrose, Ocado, M&S, a Turkish grocer) or the brand's product page",
  recipe: "the recipe page itself (prefer the source named)",
  electronics: "the maker's product page, else a major UK retailer's product page",
  service: "the business's own website",
  movie: "its IMDb or Wikipedia page",
  series: "its IMDb or Wikipedia page",
  book: "its Open Library or Wikipedia page",
  podcast: "its Apple Podcasts page",
  music: "its Wikipedia or Apple Music page",
  clothing: "the brand's product page",
};

/** Haiku with web search (cheap): one page for the item, or null. */
export function createPageFinder(apiKey: string): EnrichDeps["findPage"] {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });
  return async (item) => {
    const response = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 1500,
      output_config: { effort: "low" },
      system: `Find the single best web page for one item recommended in a UK-based group. Search at most twice. Prefer ${PAGE_PREFERENCE[item.kind] ?? "the item's own page"}. Never choose social media, marketplaces, forums, search pages or listicles. Reply with ONLY a JSON object: {"url": "<one URL copied exactly from the search results>"} or {"url": null} if nothing clearly matches.`,
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 2, user_location: { type: "approximate", country: "GB" } }],
      messages: [{ role: "user", content: `[${PICK_KIND_LABELS[item.kind]}] ${words(item)}\nWhy: ${item.note.slice(0, 200)}` }],
    });
    const results: string[] = [];
    let text = "";
    for (const b of response.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) if (r.type === "web_search_result") results.push(r.url);
      if (b.type === "text") text += b.text;
    }
    const m = text.match(/\{[\s\S]*\}/);
    let url: unknown = null;
    try {
      url = m ? (JSON.parse(m[0]) as { url?: unknown }).url : null;
    } catch {
      url = null;
    }
    return verifiedLink(typeof url === "string" ? url : null, results);
  };
}
