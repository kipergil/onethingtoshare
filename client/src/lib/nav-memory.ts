/**
 * Remembers, per address, where the page was scrolled and which page opened it, so a "Back"
 * button can go back in history (not just to the feed) and land where the reader left off.
 *
 * - A push (a link) opens a new entry: it records the page it came from, and starts at the top.
 * - A replace (e.g. typing in search) keeps the entry's "came from".
 * - Back/forward (popstate) restores the scroll position saved for that address.
 */
type Kind = "push" | "replace" | "pop";

const positions = new Map<string, number>();
const openedFrom = new Map<string, string | null>();
let current: string | null = null;
let next: Kind = "push";
let installed = false;

/** Call once, before the router starts listening. */
export function installNavMemory(w: Window = window) {
  if (installed) return;
  installed = true;
  if ("scrollRestoration" in w.history) w.history.scrollRestoration = "manual";
  const push = w.history.pushState.bind(w.history);
  const replace = w.history.replaceState.bind(w.history);
  w.history.pushState = (...args: Parameters<History["pushState"]>) => {
    next = "push";
    return push(...args);
  };
  w.history.replaceState = (...args: Parameters<History["replaceState"]>) => {
    next = "replace";
    return replace(...args);
  };
  w.addEventListener("popstate", () => {
    next = "pop";
  });
  w.addEventListener(
    "scroll",
    () => {
      if (current) positions.set(current, w.scrollY);
    },
    { passive: true },
  );
}

/**
 * The address changed to `key`: returns where to scroll — a saved position (back/forward),
 * the top (a new page), or null to stay put (the same page with new filters).
 */
export function arrive(key: string): number | null {
  const how = next;
  next = "push";
  const from = current;
  current = key;
  if (from === key) return null;
  if (how === "push") openedFrom.set(key, from);
  else if (how === "replace") openedFrom.set(key, from ? (openedFrom.get(from) ?? null) : null);
  else if (!openedFrom.has(key)) openedFrom.set(key, null);
  if (how === "pop") return positions.get(key) ?? 0;
  return from && from.split("?")[0] === key.split("?")[0] ? null : 0;
}

/** The address the current page was opened from inside the app, if any. */
export function cameFrom(): string | null {
  return current ? (openedFrom.get(current) ?? null) : null;
}

/** For tests. */
export function resetNavMemory() {
  positions.clear();
  openedFrom.clear();
  current = null;
  next = "push";
}

/** A short name for a page, for a "Back to …" button. */
export function pageName(key: string | null): string {
  if (!key) return "Feed";
  const path = key.split("?")[0];
  if (path === "/" || path.startsWith("/kind/")) return new URLSearchParams(key.split("?")[1] ?? "").get("q") ? "Results" : "Feed";
  if (path.startsWith("/u/")) return "Profile";
  if (path === "/favorites") return "Favorites";
  if (path === "/me") return "My things";
  if (path === "/discover") return "Discover";
  if (path === "/collections") return "Collections";
  if (path.startsWith("/collections/")) return "Collection";
  if (path.startsWith("/p/")) return "Item";
  if (path === "/review") return "Review";
  if (path === "/settings") return "Profile settings";
  return "Back";
}

/** Scroll to y, retrying for a moment while the page is still filling in (e.g. cached feed pages rendering). */
export function scrollToWhenReady(y: number, w: Window = window, until = Date.now() + 1500) {
  w.scrollTo(0, y);
  if (y <= 0 || Math.abs(w.scrollY - y) < 2 || Date.now() > until) return;
  w.requestAnimationFrame(() => scrollToWhenReady(y, w, until));
}
