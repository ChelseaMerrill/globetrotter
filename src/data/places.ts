import "server-only";
import { eq } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { db, schema } from "@/db";
import { failIfAsked } from "./faults";
import { priceLevelNumber, suggestCategory, type PlaceHit, type PlaceInfo } from "@/lib/places";

/**
 * Google Places API (New): text search and place details (F8). Details are
 * kept in the `place` table and reused for 30 days, so picking a place again
 * isn't billed again.
 *
 * Set PLACES_PROVIDER=fake (tests only) for canned results.
 */
const API = "https://places.googleapis.com/v1";
const REUSE_MS = 30 * 24 * 60 * 60 * 1000;

export type SearchResult =
  { ok: true; hits: PlaceHit[] } | { ok: false; reason: "not-set-up" | "unavailable" };

const fake = () =>
  process.env.PLACES_PROVIDER === "fake" && process.env.VERCEL_ENV !== "production";
const key = () => process.env.GOOGLE_MAPS_API_KEY;

async function call(path: string, init: RequestInit & { fields: string }) {
  const { fields, ...rest } = init;
  const res = await fetch(`${API}/${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key()!,
      "X-Goog-FieldMask": fields,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("Places request failed", path.split("/")[0], res.status, await res.text());
    throw new Error(`Places ${res.status}`);
  }
  return res.json();
}

/** Where a destination is, to bias searches toward it. Cached: cities don't move. */
async function destinationCenter(name: string) {
  "use cache";
  cacheLife("max");
  try {
    const data = await call("places:searchText", {
      method: "POST",
      body: JSON.stringify({ textQuery: name, pageSize: 1 }),
      fields: "places.location",
    });
    const loc = data.places?.[0]?.location;
    return loc ? { latitude: loc.latitude as number, longitude: loc.longitude as number } : null;
  } catch {
    return null;
  }
}

/** Text search, biased to the trip's first destination when there is one. */
export async function searchPlaces(
  query: string,
  destinations: { name: string; lat?: number; lng?: number }[],
): Promise<SearchResult> {
  const q = query.trim().slice(0, 200);
  if (!q) return { ok: true, hits: [] };
  if (fake()) {
    // Tests reach the "Places isn't responding" state with failSections(["places"]).
    const down = await failIfAsked("places").then(
      () => false,
      () => true,
    );
    return down ? { ok: false, reason: "unavailable" } : { ok: true, hits: fakeHits(q) };
  }
  if (!key()) return { ok: false, reason: "not-set-up" };
  try {
    // A destination picked from Places knows where it is; a typed one is looked up.
    const first = destinations[0];
    const center = !first
      ? null
      : first.lat !== undefined && first.lng !== undefined
        ? { latitude: first.lat, longitude: first.lng }
        : await destinationCenter(first.name);
    const data = await call("places:searchText", {
      method: "POST",
      body: JSON.stringify({
        textQuery: q,
        pageSize: 8,
        ...(center ? { locationBias: { circle: { center, radius: 50_000 } } } : {}),
      }),
      fields: "places.id,places.displayName,places.formattedAddress",
    });
    const hits: PlaceHit[] = (data.places ?? []).map(
      (p: { id: string; displayName?: { text?: string }; formattedAddress?: string }) => ({
        googlePlaceId: p.id,
        name: p.displayName?.text ?? "Unnamed place",
        address: p.formattedAddress ?? null,
      }),
    );
    return { ok: true, hits };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** A city, region or country suggestion for a trip's destinations. */
export type DestinationHit = { googlePlaceId: string; name: string; detail: string | null };

export type DestinationSearch =
  { ok: true; hits: DestinationHit[] } | { ok: false; reason: "not-set-up" | "unavailable" };

/**
 * Places Autocomplete limited to cities, regions and countries (F6). With a
 * session token, the keystrokes before a pick are billed as one session.
 */
export async function searchDestinations(
  query: string,
  sessionToken?: string,
): Promise<DestinationSearch> {
  const q = query.trim().slice(0, 120);
  if (!q) return { ok: true, hits: [] };
  if (fake()) {
    const down = await failIfAsked("places").then(
      () => false,
      () => true,
    );
    return down ? { ok: false, reason: "unavailable" } : { ok: true, hits: fakeDestinationHits(q) };
  }
  if (!key()) return { ok: false, reason: "not-set-up" };
  try {
    const data = await call("places:autocomplete", {
      method: "POST",
      body: JSON.stringify({
        input: q,
        includedPrimaryTypes: ["(regions)"],
        ...(sessionToken && isSessionToken(sessionToken) ? { sessionToken } : {}),
      }),
      fields:
        "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
    });
    type Prediction = {
      placeId: string;
      text?: { text?: string };
      structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
    };
    const hits: DestinationHit[] = (data.suggestions ?? [])
      .map((s: { placePrediction?: Prediction }) => s.placePrediction)
      .filter((p: Prediction | undefined): p is Prediction => !!p?.placeId)
      .map((p: Prediction) => ({
        googlePlaceId: p.placeId,
        name: p.text?.text ?? p.structuredFormat?.mainText?.text ?? "Unnamed place",
        detail: p.structuredFormat?.secondaryText?.text ?? null,
      }));
    return { ok: true, hits };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

const isSessionToken = (t: string) => /^[\w-]{1,36}$/.test(t);

export type DetailsResult =
  | { ok: true; placeId: string; place: PlaceInfo; suggested: ReturnType<typeof suggestCategory> }
  | { ok: false; reason: "not-set-up" | "unavailable" };

/** Details for a picked place: from the `place` table if fresh, else from Google. */
export async function placeDetails(
  googlePlaceId: string,
  sessionToken?: string,
): Promise<DetailsResult> {
  if (!/^[\w-]{1,300}$/.test(googlePlaceId)) return { ok: false, reason: "unavailable" };
  const [cached] = await db()
    .select()
    .from(schema.place)
    .where(eq(schema.place.googlePlaceId, googlePlaceId))
    .limit(1);
  // The fake provider's canned places can change between runs, so tests skip the cache.
  if (cached && !fake() && Date.now() - cached.fetchedAt.getTime() < REUSE_MS) {
    const place = fromRow(cached);
    return { ok: true, placeId: cached.id, place, suggested: suggestCategory(place.types) };
  }

  let place: PlaceInfo;
  let primaryType: string | null = null;
  if (fake()) {
    place = fakeDetails(googlePlaceId);
    primaryType = place.types[0] ?? null;
  } else {
    if (!key()) return { ok: false, reason: "not-set-up" };
    try {
      const session =
        sessionToken && isSessionToken(sessionToken) ? `?sessionToken=${sessionToken}` : "";
      const p = await call(`places/${googlePlaceId}${session}`, {
        method: "GET",
        fields:
          "id,displayName,formattedAddress,location,types,primaryType,photos,rating,priceLevel,regularOpeningHours.weekdayDescriptions,websiteUri,timeZone",
      });
      primaryType = p.primaryType ?? null;
      place = {
        googlePlaceId: p.id,
        name: p.displayName?.text ?? "Unnamed place",
        address: p.formattedAddress ?? null,
        lat: p.location?.latitude ?? null,
        lng: p.location?.longitude ?? null,
        // Keep the primary type first, so the suggestion stays the same from the cache.
        types: [...new Set([primaryType, ...(p.types ?? [])].filter(Boolean))] as string[],
        photoRef: p.photos?.[0]?.name ?? null,
        rating: typeof p.rating === "number" ? p.rating : null,
        priceLevel: priceLevelNumber(p.priceLevel),
        hours: p.regularOpeningHours?.weekdayDescriptions ?? null,
        website: p.websiteUri ?? null,
        timeZone: p.timeZone?.id ?? null,
      };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }

  const values = { ...place, fetchedAt: new Date() };
  const [row] = await db()
    .insert(schema.place)
    .values(values)
    .onConflictDoUpdate({ target: schema.place.googlePlaceId, set: values })
    .returning({ id: schema.place.id });
  return { ok: true, placeId: row.id, place, suggested: suggestCategory(place.types, primaryType) };
}

/** A place photo's bytes, for the owner-only photo route. */
export async function placePhoto(photoRef: string) {
  if (!/^places\/[\w-]+\/photos\/[\w-]+$/.test(photoRef)) return null;
  if (fake()) return fakePhoto(photoRef);
  if (!key()) return null;
  const res = await fetch(`${API}/${photoRef}/media?maxWidthPx=800&key=${key()}`, {
    cache: "no-store",
  });
  return res.ok ? res : null;
}

/**
 * A place's own photo, by its Google place id (destination covers). Goes
 * through placeDetails, so a photo name past its 30 days is fetched afresh.
 */
export async function photoForPlace(googlePlaceId: string) {
  const r = await placeDetails(googlePlaceId);
  return r.ok && r.place.photoRef ? placePhoto(r.place.photoRef) : null;
}

function fromRow(r: typeof schema.place.$inferSelect): PlaceInfo {
  return {
    googlePlaceId: r.googlePlaceId,
    name: r.name,
    address: r.address,
    lat: r.lat,
    lng: r.lng,
    types: r.types ?? [],
    photoRef: r.photoRef,
    rating: r.rating,
    priceLevel: r.priceLevel,
    hours: r.hours,
    website: r.website,
    timeZone: r.timeZone,
  };
}

// ---------- Test stand-in (PLACES_PROVIDER=fake) ----------

const fakePlaces: Record<string, PlaceInfo> = {
  "fake-time-out-lisboa": {
    googlePlaceId: "fake-time-out-lisboa",
    name: "Time Out Market Lisboa",
    address: "Av. 24 de Julho 49, 1200-479 Lisboa, Portugal",
    lat: 38.7069,
    lng: -9.1459,
    types: ["food_court", "restaurant", "point_of_interest"],
    photoRef: null,
    rating: 4.5,
    priceLevel: 2,
    hours: ["Monday: 10:00 AM – 12:00 AM", "Tuesday: 10:00 AM – 12:00 AM"],
    website: "https://www.timeoutmarket.com/lisboa/",
    timeZone: "Europe/Lisbon",
  },
  "fake-time-out-porto": {
    googlePlaceId: "fake-time-out-porto",
    name: "Time Out Market Porto",
    address: "Praça de Almeida Garrett, Porto, Portugal",
    lat: 41.1456,
    lng: -8.6109,
    types: ["food_court", "restaurant"],
    photoRef: null,
    rating: 4.3,
    priceLevel: 2,
    hours: null,
    website: null,
    timeZone: "Europe/Lisbon",
  },
  "fake-belem-tower": {
    googlePlaceId: "fake-belem-tower",
    name: "Belém Tower",
    address: "Av. Brasília, 1400-038 Lisboa, Portugal",
    lat: 38.6916,
    lng: -9.216,
    types: ["historical_landmark", "tourist_attraction"],
    photoRef: null,
    rating: 4.6,
    priceLevel: null,
    hours: null,
    website: null,
    timeZone: "Europe/Lisbon",
  },
};

const fakeDestinations: Record<string, PlaceInfo> = {
  "fake-lisbon": {
    googlePlaceId: "fake-lisbon",
    name: "Lisbon",
    address: "Lisbon, Portugal",
    lat: 38.7223,
    lng: -9.1393,
    types: ["locality", "political"],
    photoRef: "places/fake-lisbon/photos/fake-1",
    rating: null,
    priceLevel: null,
    hours: null,
    website: null,
    timeZone: "Europe/Lisbon",
  },
  "fake-porto": {
    googlePlaceId: "fake-porto",
    name: "Porto",
    address: "Porto, Portugal",
    lat: 41.1579,
    lng: -8.6291,
    types: ["locality", "political"],
    photoRef: "places/fake-porto/photos/fake-1",
    rating: null,
    priceLevel: null,
    hours: null,
    website: null,
    timeZone: "Europe/Lisbon",
  },
  "fake-portugal": {
    googlePlaceId: "fake-portugal",
    name: "Portugal",
    address: "Portugal",
    lat: 39.3999,
    lng: -8.2245,
    types: ["country", "political"],
    photoRef: "places/fake-portugal/photos/fake-1",
    rating: null,
    priceLevel: null,
    hours: null,
    website: null,
    timeZone: "Europe/Lisbon",
  },
  "fake-tokyo": {
    googlePlaceId: "fake-tokyo",
    name: "Tokyo",
    address: "Tokyo, Japan",
    lat: 35.6764,
    lng: 139.65,
    types: ["locality", "political"],
    photoRef: "places/fake-tokyo/photos/fake-1",
    rating: null,
    priceLevel: null,
    hours: null,
    website: null,
    timeZone: "Asia/Tokyo",
  },
};

function fakeDestinationHits(q: string): DestinationHit[] {
  const words = q
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  return Object.values(fakeDestinations)
    .filter((p) => words.every((w) => p.address!.toLowerCase().includes(w)))
    .map((p) => ({
      googlePlaceId: p.googlePlaceId,
      name: p.address!,
      detail: p.address === p.name ? null : p.address!.split(", ").slice(1).join(", "),
    }));
}

function fakeHits(q: string): PlaceHit[] {
  const words = q.toLowerCase().split(/\s+/);
  return Object.values(fakePlaces)
    .filter((p) => words.every((w) => p.name.toLowerCase().includes(w)))
    .map((p) => ({ googlePlaceId: p.googlePlaceId, name: p.name, address: p.address }));
}

function fakeDetails(id: string): PlaceInfo {
  return (
    fakePlaces[id] ??
    fakeDestinations[id] ?? { ...fakePlaces["fake-belem-tower"], googlePlaceId: id }
  );
}

/** A plain colored picture for the fake provider's photos, labeled with the place. */
function fakePhoto(photoRef: string) {
  const id = photoRef.split("/")[1];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#4f7f9c"/><text x="40" y="460" font-size="48" fill="#fff">${id}</text></svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml" } });
}
