/**
 * What the service worker may keep, and where. Shared by the worker (src/sw/sw.ts)
 * and the app (to clear the private caches on sign-out), so it imports nothing.
 */

/** Cache names. `pages` and `files` hold the owner's data; `static` holds only build assets. */
export const CACHES = {
  pages: "gt-pages-v1",
  files: "gt-files-v1",
  static: "gt-static-v1",
} as const;

/** The caches that hold private data: cleared on sign-out. */
export const PRIVATE_CACHES = [CACHES.pages, CACHES.files];

/** Lists the pages and files to keep offline; see src/app/api/offline/route.ts. */
export const OFFLINE_LIST_URL = "/api/offline";

export type CacheKind = keyof typeof CACHES;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/**
 * The read-only pages that can open offline: home, years, and a trip's
 * itinerary, ideas (and each idea), costs, balances and map. Forms (new, edit, settings,
 * a cost's edit page) are left out: they can't save without a connection.
 */
const OFFLINE_PAGES = [
  /^\/$/,
  /^\/year\/\d{4}$/,
  new RegExp(`^/trips/${UUID}(/(ideas|costs|costs/balances|map))?$`, "i"),
  // An idea's detail page (read-only; editing needs a connection).
  new RegExp(`^/trips/${UUID}/ideas/${UUID}$`, "i"),
];

export function isOfflinePage(pathname: string): boolean {
  return OFFLINE_PAGES.some((p) => p.test(pathname));
}

/** React Server Component requests (navigations and prefetches inside the app). */
function isRsc(url: URL, headers: Headers): boolean {
  return headers.get("rsc") === "1" || url.searchParams.has("_rsc");
}

/**
 * Which cache a request belongs in, or null to leave it to the network.
 * Only same-origin GETs are ever cached.
 */
export function cacheKind(
  request: { method: string; url: string; headers: Headers },
  origin: string,
): CacheKind | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.origin !== origin) return null;
  const path = url.pathname;
  // Build output: hashed names, the same for everyone, safe to keep.
  if (path.startsWith("/_next/static/")) return "static";
  // Private files behind the owner check in /files. Their names never change
  // (Blob adds a random suffix), so a kept copy never goes stale.
  if (path.startsWith("/files/trips/")) return "files";
  // RSC payloads aren't kept: offline, Next falls back to a full page load,
  // which the worker answers from the page cache.
  if (isRsc(url, request.headers)) return null;
  if (isOfflinePage(path)) return "pages";
  return null;
}

/**
 * Only a complete, same-origin 200 that wasn't redirected is kept. Signed-out
 * requests are redirected to /sign-in by the proxy, so they never qualify.
 */
export function isKeepable(response: {
  status: number;
  type: string;
  redirected: boolean;
}): boolean {
  return response.status === 200 && response.type === "basic" && !response.redirected;
}

/** Build assets (scripts, styles, fonts) a cached page needs, so it still runs offline. */
export function assetUrls(html: string): string[] {
  const found = html.match(/\/_next\/static\/[^"'\\\s<>()]+/g) ?? [];
  return [...new Set(found.map((u) => u.replace(/&amp;/g, "&")))];
}

/** Cached URLs that are no longer on the offline list, to drop after a refresh. */
export function staleUrls(cached: string[], keep: string[], origin: string): string[] {
  const wanted = new Set(keep.map((u) => new URL(u, origin).href));
  return cached.filter((u) => !wanted.has(new URL(u, origin).href));
}

/** Messages between the app and the worker. */
export type ToWorker = { type: "warm"; force?: boolean } | { type: "forget" };
export type FromWorker = { type: "offline-ready"; at: number };

/** Shown for a page that isn't saved, when there's no connection. */
export const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F6F0E4">
<title>Offline · Globetrotter</title>
<style>
body{margin:0;min-height:100dvh;background:#f6f0e4;color:#2a251f;font:16px/1.5 system-ui,sans-serif;display:flex;flex-direction:column}
.bar{background:#efe0bc;color:#4f3a0c;padding:10px 16px;font-weight:600;font-size:13px}
main{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center}
h1{font:600 24px Georgia,serif;margin:0}
p{margin:0;color:#5f564b;max-width:300px}
a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:12px;background:#a84a2b;color:#fff;font-weight:600;text-decoration:none;margin-top:8px}
</style></head>
<body><div class="bar" role="status">You’re offline. Viewing your saved copy — editing is paused.</div>
<main><h1>Not saved for offline</h1>
<p>This page needs a connection. Your upcoming trips’ itinerary, ideas, costs and attachments still open.</p>
<a href="/">Go to your trips</a></main></body></html>`;
