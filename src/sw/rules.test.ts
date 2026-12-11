import { describe, expect, test } from "vitest";
import { assetUrls, cacheKind, isKeepable, isOfflinePage, staleUrls } from "./rules";

const origin = "https://globetrotter.example";
const trip = "0b6f3c1e-8a2d-4f5b-9c7e-1d2e3f4a5b6c";
const get = (path: string, headers: Record<string, string> = {}, method = "GET") => ({
  method,
  url: new URL(path, origin).href,
  headers: new Headers(headers),
});

describe("isOfflinePage", () => {
  test("home, years and a trip's read-only sections open offline", () => {
    for (const path of [
      "/",
      "/year/2027",
      `/trips/${trip}`,
      `/trips/${trip}/ideas`,
      `/trips/${trip}/costs`,
      `/trips/${trip}/costs/balances`,
      `/trips/${trip}/map`,
      `/trips/${trip}/ideas/${trip}`,
    ]) {
      expect(isOfflinePage(path), path).toBe(true);
    }
  });

  test("forms, settings and sign-in are never kept", () => {
    for (const path of [
      "/sign-in",
      "/settings",
      "/trips/new",
      `/trips/${trip}/edit`,
      `/trips/${trip}/settings`,
      `/trips/${trip}/costs/new`,
      `/trips/${trip}/ideas/new`,
      `/trips/${trip}/costs/${trip}`,
      "/trips/not-a-trip",
      "/styleguide",
    ]) {
      expect(isOfflinePage(path), path).toBe(false);
    }
  });
});

describe("cacheKind", () => {
  test("sorts what may be kept into its cache", () => {
    expect(cacheKind(get("/_next/static/chunks/app.js"), origin)).toBe("static");
    expect(cacheKind(get("/files/trips/x/attachments/ticket.pdf?name=Ticket.pdf"), origin)).toBe(
      "files",
    );
    expect(cacheKind(get(`/trips/${trip}/costs`), origin)).toBe("pages");
    expect(cacheKind(get(`/trips/${trip}?day=2027-06-14`), origin)).toBe("pages");
  });

  test("only same-origin GETs", () => {
    expect(cacheKind(get(`/trips/${trip}`, {}, "POST"), origin)).toBeNull();
    expect(cacheKind(get(`/trips/${trip}`, {}, "HEAD"), origin)).toBeNull();
    expect(cacheKind(get("https://maps.googleapis.com/maps/api/js"), origin)).toBeNull();
    expect(cacheKind(get("https://cdn.example/_next/static/a.js"), origin)).toBeNull();
  });

  test("leaves RSC payloads, the offline list and auth to the network", () => {
    expect(cacheKind(get(`/trips/${trip}`, { RSC: "1" }), origin)).toBeNull();
    expect(cacheKind(get(`/trips/${trip}?_rsc=abc12`), origin)).toBeNull();
    expect(cacheKind(get("/api/offline"), origin)).toBeNull();
    expect(cacheKind(get("/api/auth/session"), origin)).toBeNull();
    expect(cacheKind(get("/sign-in"), origin)).toBeNull();
    expect(cacheKind(get("/_next/image?url=x"), origin)).toBeNull();
    expect(cacheKind(get("/files/other/secret.pdf"), origin)).toBeNull();
  });
});

describe("isKeepable", () => {
  const ok = { status: 200, type: "basic", redirected: false };
  test("keeps a plain same-origin 200", () => {
    expect(isKeepable(ok)).toBe(true);
  });
  test("drops redirects (signed out → /sign-in), errors, partial and opaque responses", () => {
    expect(isKeepable({ ...ok, redirected: true })).toBe(false);
    expect(isKeepable({ ...ok, type: "opaqueredirect", status: 0 })).toBe(false);
    expect(isKeepable({ ...ok, type: "opaque", status: 0 })).toBe(false);
    expect(isKeepable({ ...ok, status: 206 })).toBe(false);
    expect(isKeepable({ ...ok, status: 404 })).toBe(false);
    expect(isKeepable({ ...ok, status: 500 })).toBe(false);
  });
});

describe("assetUrls", () => {
  test("finds scripts, styles and fonts in a page, once each", () => {
    const html = `
      <link rel="stylesheet" href="/_next/static/chunks/app.css?dpl=dpl_1" />
      <link rel="preload" href="/_next/static/media/inter.woff2" as="font" />
      <script src="/_next/static/chunks/main.js" async=""></script>
      <script>self.__next_f.push([1,"2:I[\\"/_next/static/chunks/page.js\\"]"])</script>
      <script src="/_next/static/chunks/main.js"></script>
      <img src="/files/trips/x/cover.jpg" />`;
    expect(assetUrls(html)).toEqual([
      "/_next/static/chunks/app.css?dpl=dpl_1",
      "/_next/static/media/inter.woff2",
      "/_next/static/chunks/main.js",
      "/_next/static/chunks/page.js",
    ]);
  });

  test("decodes escaped ampersands in attributes", () => {
    expect(assetUrls(`<script src="/_next/static/a.js?v=1&amp;w=2"></script>`)).toEqual([
      "/_next/static/a.js?v=1&w=2",
    ]);
  });
});

describe("staleUrls", () => {
  test("lists saved copies that are no longer wanted", () => {
    const cached = [
      `${origin}/`,
      `${origin}/trips/${trip}`,
      `${origin}/trips/${trip}?day=2027-06-14`,
      `${origin}/trips/old`,
    ];
    expect(staleUrls(cached, ["/", `/trips/${trip}`], origin)).toEqual([
      `${origin}/trips/${trip}?day=2027-06-14`,
      `${origin}/trips/old`,
    ]);
  });
});
