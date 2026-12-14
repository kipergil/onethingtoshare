/**
 * Quick links on an item's page, by kind: IMDb for films and series, Google Maps for places,
 * Amazon for electronics, a Google search for everything else. Built from the title and the
 * "By" field (director, area, brand…). Left out when the item's own link already goes there.
 */
import type { PickKind } from "./enums.js";

export interface QuickLink {
  id: "imdb" | "maps" | "amazon" | "google";
  label: string;
  href: string;
}

interface Item {
  kind: PickKind;
  title: string;
  creator?: string | null;
  link_url?: string | null;
}

/** "Brand" + "Brand Product" → "Brand Product", not "Brand Brand Product". */
function words(title: string, creator?: string | null): string {
  const t = title.trim();
  const c = (creator ?? "").trim();
  if (!c || t.toLowerCase().includes(c.toLowerCase())) return t;
  return `${t} ${c}`;
}

const hostOf = (url: string | null | undefined) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "").toLowerCase() : "";
  } catch {
    return "";
  }
};

/** The item's own link already points at this service. */
function alreadyThere(id: QuickLink["id"], link: string | null | undefined): boolean {
  const host = hostOf(link);
  if (!host) return false;
  const path = (() => {
    try {
      return new URL(link!).pathname;
    } catch {
      return "";
    }
  })();
  switch (id) {
    case "imdb":
      return host.endsWith("imdb.com");
    case "maps":
      return host === "maps.app.goo.gl" || host === "goo.gl" || host.startsWith("maps.google.") || (/^google\./.test(host) && path.startsWith("/maps"));
    case "amazon":
      return /(^|\.)amazon\.[a-z.]+$/.test(host) || host === "amzn.to" || host === "amzn.eu";
    case "google":
      return /^google\./.test(host) && path.startsWith("/search");
  }
}

export function quickLinkFor(item: Item): QuickLink | null {
  const q = (s: string) => encodeURIComponent(s);
  let link: QuickLink;
  switch (item.kind) {
    case "movie":
    case "series":
      link = { id: "imdb", label: "IMDb", href: `https://www.imdb.com/find/?q=${q(item.title.trim())}&s=tt` };
      break;
    case "place": {
      const where = [item.title.trim(), (item.creator ?? "").trim()].filter(Boolean).join(", ");
      link = { id: "maps", label: "Google Maps", href: `https://www.google.com/maps/search/?api=1&query=${q(where)}` };
      break;
    }
    case "electronics":
      link = { id: "amazon", label: "Amazon", href: `https://www.amazon.co.uk/s?k=${q(words(item.title, item.creator))}` };
      break;
    default:
      link = { id: "google", label: "Search on Google", href: `https://www.google.com/search?q=${q(words(item.title, item.creator))}` };
  }
  return alreadyThere(link.id, item.link_url) ? null : link;
}
