/**
 * Google Analytics, through Google Tag Manager (VITE_GTM_ID, "GTM-…") or straight to GA4
 * (VITE_GA_MEASUREMENT_ID, "G-…"). Both ids are public and safe in the browser; with neither set
 * nothing is loaded. Consent Mode v2: nothing is stored on the visitor's device until they accept
 * the cookie notice; before that Google only receives cookieless, anonymous pings. Never send names,
 * emails or member ids: events carry what was done (a search, a like, a swipe), not who did it.
 *
 * With Tag Manager, each event is a data layer push { event: "search", search_term: "simit", … };
 * the container's GA4 tags turn them into GA4 events (see README, "Analytics").
 */

const GTM_ID = (import.meta.env.VITE_GTM_ID ?? "").trim();
const GA4_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID ?? "").trim();
/** The tag in use, if any: a Tag Manager container wins over a direct GA4 id. */
export const GA_ID = GTM_ID || GA4_ID;
export const CONSENT_KEY = "oburpedia:analytics-consent";
export type Consent = "granted" | "denied";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

let mode: "gtm" | "gtag" | null = null;
/** Parameters of the last Tag Manager event, cleared on the next so they don't carry over. */
let lastKeys: string[] = [];

export function storedConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

/** Starts the tag once. Page views are sent by trackPage (the app is a single-page app). */
export function initAnalytics(id = GA_ID): boolean {
  if (!id || mode || typeof window === "undefined") return mode !== null;
  mode = /^GTM-/i.test(id) ? "gtm" : "gtag";
  lastKeys = [];
  window.dataLayer = window.dataLayer ?? [];
  // gtag must push the arguments object itself, not an array: that is what gtag.js and GTM read.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  // Consent first, before any tag can fire.
  window.gtag("consent", "default", {
    analytics_storage: storedConsent() === "granted" ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  const s = document.createElement("script");
  s.async = true;
  if (mode === "gtm") {
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  } else {
    window.gtag("js", new Date());
    window.gtag("config", id, { send_page_view: false });
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  }
  document.head.appendChild(s);
  return true;
}

export function setConsent(value: Consent) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
  window.gtag?.("consent", "update", { analytics_storage: value });
  window.dispatchEvent(new Event("oburpedia:consent"));
}

export type EventParams = Record<
  string,
  string | number | boolean | null | undefined
>;

/** Drops empty values and trims text to GA's 100-character parameter limit. */
export function cleanParams(
  params: EventParams = {},
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === "") continue;
    out[k] = typeof v === "string" ? v.slice(0, 100) : v;
  }
  return out;
}

export function track(name: string, params?: EventParams) {
  if (!mode || !window.gtag) return;
  const clean = cleanParams(params);
  if (mode === "gtag") {
    window.gtag("event", name, clean);
    return;
  }
  // Tag Manager keeps every pushed key until it is overwritten: unset the last event's leftovers.
  const reset = Object.fromEntries(
    lastKeys.filter((k) => !(k in clean)).map((k) => [k, undefined]),
  );
  window.dataLayer!.push({ ...reset, event: name, ...clean });
  lastKeys = Object.keys(clean);
}

/** Pages whose address is a member's own space; their paths are reported without the member's name. */
export function pagePath(path: string): string {
  return path.replace(/^\/u\/[^/?#]+/, "/u/:username");
}

export function trackPage(path: string, search: string) {
  const p = pagePath(path);
  track("page_view", {
    page_path: p + (search ? `?${search.replace(/^\?/, "")}` : ""),
    page_location:
      location.origin + p + (search ? `?${search.replace(/^\?/, "")}` : ""),
    page_title: document.title,
  });
}

/** A search term as it is worth counting: trimmed, single-spaced, lower case. Empty means "no search". */
export function searchTerm(q: string | null | undefined): string {
  return (q ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("tr")
    .slice(0, 100);
}

export function setSignedIn(signedIn: boolean) {
  if (!mode || !window.gtag) return;
  if (mode === "gtm")
    window.dataLayer!.push({ signed_in: signedIn ? "yes" : "no" });
  else
    window.gtag("set", "user_properties", {
      signed_in: signedIn ? "yes" : "no",
    });
}

export interface ListQuery {
  q: string;
  /** Types and tags, e.g. ["place:shop", "recipe"]. */
  filters: string[];
  img?: boolean;
  link?: boolean;
  sort?: string;
}

/**
 * What a finished search or filter is reported as: "search" when words were typed (GA's own
 * search report reads search_term), "filter" when only types or flags were picked, nothing for the
 * plain feed. `key` identifies the query so the same one is counted once, not on every re-render.
 */
export function listEvent(
  where: string,
  query: ListQuery,
  results: number,
): { key: string; name: string; params: EventParams } | null {
  const term = searchTerm(query.q);
  const filters = [...query.filters].sort().join(",");
  const flags = [query.img ? "with_image" : "", query.link ? "with_link" : ""]
    .filter(Boolean)
    .join(",");
  if (!term && !filters && !flags) return null;
  const params: EventParams = {
    where,
    filters,
    flags,
    sort: query.sort,
    results,
    no_results: results === 0,
  };
  if (term) params.search_term = term;
  return {
    key: [where, term, filters, flags].join("|"),
    name: term ? "search" : "filter",
    params,
  };
}
