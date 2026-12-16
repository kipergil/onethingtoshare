import dns from "node:dns";
import net from "node:net";

/* ------------------------------------------------------------------ CSP -- */

/** Clerk publishable keys encode the Frontend API host: pk_test_<base64("host$")>. */
export function clerkFrontendApiFromKey(publishableKey: string | undefined): string | null {
  const m = /^pk_(?:test|live)_(.+)$/.exec(publishableKey ?? "");
  if (!m) return null;
  try {
    const decoded = Buffer.from(m[1], "base64").toString("utf8").replace(/\$$/, "");
    return /^[a-z0-9.-]+$/i.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

/**
 * Explicit Content-Security-Policy. Every third-party tag the app loads has its host here:
 * - Clerk: its Frontend API (clerk-js bundle + API), img.clerk.com (avatars), clerk telemetry
 * - Cloudflare Turnstile: Clerk's bot protection on sign-up (script + frame)
 * - cdn.protect.clerk.com + *.client.protect.clerk.com: Clerk Core 3 bot protection (script + probes, which test several ports)
 * Images allow any https source because members link their own cover images.
 */
export function buildCspDirectives(opts: { clerkFrontendApi: string | null; dev: boolean }) {
  const clerk = opts.clerkFrontendApi ? [`https://${opts.clerkFrontendApi}`] : [];
  const turnstile = "https://challenges.cloudflare.com";
  const clerkProtect = "https://cdn.protect.clerk.com";
  const clerkProtectProbes = "https://*.client.protect.clerk.com:*";
  return {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    formAction: ["'self'"],
    // kipergil.github.io: the feedback widget's script (it posts to our own /api/feedback).
    // googletagmanager.com: Google Tag Manager / gtag.js, loaded only when VITE_GTM_ID or
    // VITE_GA_MEASUREMENT_ID is set; tagassistant.google.com: GTM's preview (debug) mode.
    scriptSrc: ["'self'", ...clerk, clerkProtect, turnstile, "https://kipergil.github.io", "https://www.googletagmanager.com", "https://tagassistant.google.com", ...(opts.dev ? ["'unsafe-inline'"] : [])],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:", "blob:", "https:"],
    fontSrc: ["'self'", "data:"],
    connectSrc: [
      "'self'",
      ...clerk,
      "https://clerk-telemetry.com",
      // Google Analytics hits (the region host varies, e.g. region1.google-analytics.com).
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://www.googletagmanager.com",
      "https://tagassistant.google.com",
      clerkProtect,
      clerkProtectProbes,
      ...(opts.dev ? ["ws:", "wss:"] : []),
    ],
    frameSrc: ["'self'", ...clerk, turnstile],
    workerSrc: ["'self'", "blob:"],
    upgradeInsecureRequests: opts.dev ? null : [],
  };
}

/* ----------------------------------------------------------------- SSRF -- */

const blocked = new net.BlockList();
for (const [net4, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net4, prefix, "ipv4");
}
for (const [net6, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net6, prefix, "ipv6");
}

/** True for private, loopback, link-local, multicast, reserved and documentation ranges. */
export function isPrivateAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 0) return true; // not an IP: refuse rather than guess
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return isPrivateAddress(mapped[1]);
    return blocked.check(address, "ipv6");
  }
  return blocked.check(address, "ipv4");
}

export class SsrfError extends Error {}

export type Resolver = (hostname: string) => Promise<Array<{ address: string; family: number }>>;
const defaultResolver: Resolver = (hostname) => dns.promises.lookup(hostname, { all: true });

/**
 * Validate a user-supplied URL before any server-side fetch: http(s) only, default
 * ports only, no credentials, and every resolved address must be public.
 */
export async function assertPublicUrl(raw: string, resolve: Resolver = defaultResolver): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SsrfError("Not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SsrfError("Only http and https links can be fetched");
  if (url.username || url.password) throw new SsrfError("Links with credentials are not allowed");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SsrfError("Only standard ports are allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new SsrfError("That address is not reachable");
    return url;
  }
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new SsrfError("That address is not reachable");
  }
  let addrs: Array<{ address: string }>;
  try {
    addrs = await resolve(host);
  } catch {
    throw new SsrfError("That host could not be found");
  }
  if (addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) {
    throw new SsrfError("That address is not reachable");
  }
  return url;
}

/**
 * A dns lookup for http(s).request that refuses private addresses at CONNECT time,
 * closing the DNS-rebinding gap between assertPublicUrl and the actual connection.
 */
export const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return (callback as (e: Error) => void)(err);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isPrivateAddress(a.address))) {
      return (callback as (e: Error) => void)(new SsrfError("That address is not reachable"));
    }
    if ((options as dns.LookupOptions).all) return (callback as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    (callback as (e: null, a: string, f: number) => void)(null, list[0].address, list[0].family);
  });
};
