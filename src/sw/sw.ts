/// <reference lib="webworker" />
/**
 * Service worker (F30): read-only offline copies of upcoming trips.
 * Bundled into public/sw.js by scripts/build-sw.mjs; registered by
 * src/components/offline.tsx in production builds only.
 *
 * Privacy: it only ever stores same-origin GET responses that came back 200
 * without a redirect, i.e. the signed-in owner's pages (signed-out requests are
 * redirected to /sign-in by the proxy). Everything lives in this browser's
 * Cache Storage; the private caches are emptied when the app reaches /sign-in.
 */
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  RangeRequestsPlugin,
  Serwist,
  type SerwistPlugin,
} from "serwist";
import {
  assetUrls,
  CACHES,
  cacheKind,
  isKeepable,
  OFFLINE_FALLBACK_HTML,
  OFFLINE_LIST_URL,
  PRIVATE_CACHES,
  staleUrls,
  type FromWorker,
  type ToWorker,
} from "./rules";

declare const self: ServiceWorkerGlobalScope;

const MONTH = 30 * 24 * 60 * 60; // matches the session length in src/auth.ts
const WARM_EVERY_MS = 15 * 60 * 1000;
const matchOptions = { ignoreVary: true };

/** Keeps only the owner's complete, unredirected responses. */
const keepable: SerwistPlugin = {
  cacheWillUpdate: async ({ response }) => (isKeepable(response) ? response : null),
};

const offlinePage = () =>
  new Response(OFFLINE_FALLBACK_HTML, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });

/** Offline and not saved under this exact URL: try it without the query, then explain. */
const fallback = (cacheName: string | null): SerwistPlugin => ({
  handlerDidError: async ({ request }) => {
    if (cacheName) {
      const cache = await caches.open(cacheName);
      const kept = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (kept) return kept;
    }
    return request.mode === "navigate" ? offlinePage() : undefined;
  },
});

const expire = (maxEntries: number) =>
  new ExpirationPlugin({ maxEntries, maxAgeSeconds: MONTH, purgeOnQuotaError: true });

const serwist = new Serwist({
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request }) => cacheKind(request, self.location.origin) === "static",
      handler: new CacheFirst({
        cacheName: CACHES.static,
        matchOptions,
        plugins: [keepable, expire(600)],
      }),
    },
    {
      matcher: ({ request }) => cacheKind(request, self.location.origin) === "files",
      handler: new CacheFirst({
        cacheName: CACHES.files,
        matchOptions,
        plugins: [keepable, new RangeRequestsPlugin(), expire(300), fallback(CACHES.files)],
      }),
    },
    {
      // Fresh when online; the saved copy when not.
      matcher: ({ request }) => cacheKind(request, self.location.origin) === "pages",
      handler: new NetworkFirst({
        cacheName: CACHES.pages,
        matchOptions,
        plugins: [keepable, expire(200), fallback(CACHES.pages)],
      }),
    },
    {
      // Any other screen (forms, settings): never kept; offline, say so instead of failing.
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: new NetworkOnly({ plugins: [fallback(null)] }),
    },
  ],
});

serwist.addEventListeners();

let lastWarm = 0;

async function tell(message: FromWorker, client?: Client | null) {
  const targets = client ? [client] : await self.clients.matchAll({ type: "window" });
  for (const c of targets) c.postMessage(message);
}

async function forget() {
  lastWarm = 0;
  await Promise.all(PRIVATE_CACHES.map((name) => caches.delete(name)));
}

/** Runs `work` over `items`, a few at a time, so a refresh doesn't swamp the server. */
async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await work(item).catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: size }, worker));
}

/**
 * Saves the upcoming trips' pages and files (and the scripts and styles those
 * pages use), then drops saved pages and files that are no longer on the list.
 */
async function warm(event: ExtendableMessageEvent, force: boolean) {
  const client = event.source instanceof Client ? event.source : null;
  if (!force && lastWarm && Date.now() - lastWarm < WARM_EVERY_MS) {
    return tell({ type: "offline-ready", at: lastWarm }, client);
  }

  const list = await fetch(OFFLINE_LIST_URL, { cache: "no-store" });
  if (list.redirected || list.status === 401 || list.status === 403) return forget();
  if (!list.ok) return;
  const { urls } = (await list.json()) as { urls: string[] };

  const assets = new Set<string>();
  await inBatches(urls, 3, async (url) => {
    const response = await serwist.handleRequest({ request: new Request(url), event });
    if (!response || !isKeepable(response)) return;
    if (response.headers.get("content-type")?.includes("text/html")) {
      for (const asset of assetUrls(await response.text())) assets.add(asset);
    }
  });
  await inBatches([...assets], 6, async (url) => {
    await serwist.handleRequest({ request: new Request(url), event });
  });

  for (const name of PRIVATE_CACHES) {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    const stale = new Set(
      staleUrls(
        keys.map((k) => k.url),
        urls,
        self.location.origin,
      ),
    );
    await Promise.all(keys.filter((k) => stale.has(k.url)).map((k) => cache.delete(k)));
  }

  lastWarm = Date.now();
  await tell({ type: "offline-ready", at: lastWarm });
}

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  const data = event.data as ToWorker | undefined;
  if (data?.type === "warm") event.waitUntil(warm(event, !!data.force));
  if (data?.type === "forget") event.waitUntil(forget());
});
