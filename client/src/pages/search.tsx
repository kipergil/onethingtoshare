import { useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { searchRedirect } from "@/lib/search";

/**
 * Search now lives on the feed. Old /search links (and bookmarks) land there with the same words,
 * type, tag and flags; an empty one focuses the feed's search box.
 */
export default function SearchPage() {
  const search = useSearch();
  const [, navigate] = useLocation();
  useEffect(() => {
    const target = searchRedirect(search);
    navigate(target, { replace: true, state: { focusSearch: target === "/" } });
    // Once: this page is left as soon as it navigates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
