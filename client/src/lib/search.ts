/**
 * Old search links: /search?q=granola&types=supermarket_product,book:fiction&img=1&link=1&top=1.
 * Search moved onto the feed, which shows one type (and one of its tags) at a time, so a link
 * that named exactly one type keeps it; one naming several searches every type.
 */
import { isPickKind } from "@shared/enums";
import { href } from "./feed-search";

export function searchRedirect(search: string): string {
  const p = new URLSearchParams(search);
  const types = (p.get("types") ?? "").split(",").filter(Boolean);
  const kinds = [...new Set(types.map((t) => t.split(":")[0]))].filter(isPickKind);
  const kind = kinds.length === 1 ? kinds[0] : undefined;
  const tag = kind ? types.find((t) => t.startsWith(`${kind}:`))?.split(":")[1] : undefined;
  return href(kind ? `/kind/${kind}` : "/", {
    q: p.get("q") ?? "",
    category: tag,
    img: p.get("img") === "1",
    link: p.get("link") === "1",
    top: p.get("top") === "1",
  });
}
