import { useLocation, useSearch } from "wouter";
import { isCategoryOf } from "@shared/categories";
import { isPickKind } from "@shared/enums";

/**
 * Where "Share" goes from a page: from a kind's feed (/kind/movie?category=drama) the new
 * pick starts as that kind with that tag; anywhere else it starts blank.
 */
export function newPickHref(location: string, search: string): string {
  const kind = /^\/kind\/([^/?#]+)/.exec(location)?.[1];
  if (!isPickKind(kind)) return "/new";
  const params = new URLSearchParams({ kind });
  const category = new URLSearchParams(search).get("category");
  if (category && isCategoryOf(kind, category)) params.set("category", category);
  return `/new?${params}`;
}

export function useNewPickHref(): string {
  const [location] = useLocation();
  return newPickHref(location, useSearch());
}
