/**
 * Old search links: /search?q=granola&types=supermarket_product,book:fiction&img=1&link=1&top=1.
 * Search moved onto the feed, which takes the same list of types and tags, so they land there unchanged.
 */
import { href, readFeedSearch } from "./feed-search";

export function searchRedirect(search: string): string {
  return href(readFeedSearch(search));
}
