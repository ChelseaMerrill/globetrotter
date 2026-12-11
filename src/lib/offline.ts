import { attachmentHref, fileUrl } from "./files";
import { todayIn, tripStatus } from "./home";

/** At most this many trips are kept offline, soonest first. */
export const OFFLINE_TRIP_LIMIT = 10;

export type OfflineTrip = {
  id: string;
  year: number;
  startDate: string | null;
  endDate: string | null;
  timeZone: string;
  coverBlob: string | null;
};

/** In-progress and upcoming trips (F30), soonest first. */
export function offlineTrips<T extends OfflineTrip>(trips: T[], now: Date): T[] {
  return trips
    .filter((t) => {
      const { status } = tripStatus(t, todayIn(t.timeZone, now));
      return status === "now" || status === "upcoming";
    })
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!))
    .slice(0, OFFLINE_TRIP_LIMIT);
}

/** The trip pages that open offline: itinerary, ideas, costs, balances and map. */
export function tripPages(id: string): string[] {
  const base = `/trips/${id}`;
  return [base, `${base}/ideas`, `${base}/costs`, `${base}/costs/balances`, `${base}/map`];
}

/**
 * Every URL the service worker should keep for offline use: home, the trips'
 * years, each trip's pages, and its cover, attachments and receipts, using the
 * same URLs the pages link to.
 */
export function offlineUrls({
  trips,
  attachments,
  receipts,
  ideas = [],
}: {
  trips: OfflineTrip[];
  attachments: { tripId: string; pathname: string; fileName: string }[];
  receipts: { tripId: string; pathname: string }[];
  ideas?: { tripId: string; id: string }[];
}): string[] {
  const ids = new Set(trips.map((t) => t.id));
  const urls = [
    "/",
    ...[...new Set(trips.map((t) => t.year))].map((y) => `/year/${y}`),
    ...trips.flatMap((t) => [...tripPages(t.id), ...(t.coverBlob ? [fileUrl(t.coverBlob)] : [])]),
    ...attachments
      .filter((a) => ids.has(a.tripId))
      .map((a) => attachmentHref(fileUrl(a.pathname), a.fileName)),
    ...receipts.filter((r) => ids.has(r.tripId)).map((r) => fileUrl(r.pathname)),
    ...ideas.filter((i) => ids.has(i.tripId)).map((i) => `/trips/${i.tripId}/ideas/${i.id}`),
  ];
  return [...new Set(urls)];
}

/** "saved just now", "saved 2 min ago", "saved 3 h ago", "saved Jun 14" (F30, S-Itinerary). */
export function savedAgo(at: number, now: number): string {
  const min = Math.max(0, Math.floor((now - at) / 60_000));
  if (min < 1) return "saved just now";
  if (min < 60) return `saved ${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `saved ${h} h ago`;
  return `saved ${new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}
