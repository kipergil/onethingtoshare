import { useLocation, useSearch } from "wouter";

/** Where to come back to after signing in: a same-site path only, never another origin. */
export function safeRedirect(raw: string | null | undefined, fallback = "/") {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // The auth pages themselves are never a destination: they would loop.
  if (/^\/sign-(in|up)(\/|\?|#|$)/.test(raw)) return fallback;
  return raw;
}

export function signInHref(returnTo: string, page: "sign-in" | "sign-up" = "sign-in") {
  const to = safeRedirect(returnTo, "");
  return to && to !== "/" ? `/${page}?redirect=${encodeURIComponent(to)}` : `/${page}`;
}

/** The sign-in link for the page the visitor is on now, query string included. */
export function useSignInHref(page: "sign-in" | "sign-up" = "sign-in") {
  const [location] = useLocation();
  const search = useSearch();
  return signInHref(search ? `${location}?${search}` : location, page);
}
