import type { PlaceCategory } from "./categories";
import { shortArea } from "./places";

/* ---------- Trip map (F26–F28) ---------- */

/** A pin: an itinerary item at a place (solid), or an unscheduled idea (dashed). */
export type MapPlace = {
  id: string;
  kind: "item" | "idea";
  name: string;
  category: PlaceCategory;
  lat: number;
  lng: number;
  address: string | null;
  photoRef: string | null;
  googlePlaceId: string | null;
  notes: string | null;
  /** Items only. */
  startDate: string | null;
  endDate: string | null;
  startTime: string | null;
  allDay: boolean;
};

export type MapFilter = "all" | "scheduled" | "ideas";
export type LatLng = { lat: number; lng: number };

export function filterPlaces(places: MapPlace[], f: MapFilter) {
  if (f === "all") return places;
  return places.filter((p) => (f === "ideas" ? p.kind === "idea" : p.kind === "item"));
}

const day = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });

/**
 * When a pin happens. Long (preview): "Mon, Jun 14 · 10:00", "Jun 13–17",
 * "Not scheduled · Porto". Short (lists): "Jun 14 · 10:00".
 */
export function placeWhen(p: MapPlace, long = false): string {
  if (p.kind === "idea" || !p.startDate) {
    const town = shortArea(p.address);
    return long ? `Not scheduled${town ? ` · ${town}` : ""}` : "Idea";
  }
  if (p.endDate && p.endDate > p.startDate) {
    const a = day(p.startDate, { month: "short", day: "numeric" });
    const sameMonth = p.startDate.slice(0, 7) === p.endDate.slice(0, 7);
    const b = day(p.endDate, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" });
    return `${a}–${b}`;
  }
  const d = day(
    p.startDate,
    long
      ? { weekday: "short", month: "short", day: "numeric" }
      : { month: "short", day: "numeric" },
  );
  return p.allDay || !p.startTime ? d : `${d} · ${p.startTime}`;
}

/** The box around every point, for fitting the map. */
export function boundsOf(points: LatLng[]) {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    north: Math.max(...lats),
    south: Math.min(...lats),
    east: Math.max(...lngs),
    west: Math.min(...lngs),
  };
}

/**
 * Where a point sits in the sketch map, as fractions (0–1) of its width and
 * height, with a margin so pins aren't cut off. Longitude is scaled by the
 * latitude so distances look right.
 */
export function projector(points: LatLng[], aspect: number, margin = 0.14) {
  const b = boundsOf(points);
  if (!b) return () => ({ x: 0.5, y: 0.5 });
  const midLat = (b.north + b.south) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  // Span in "flat" units; a lone point gets a small box around it.
  let w = Math.max((b.east - b.west) * k, 0.01);
  let h = Math.max(b.north - b.south, 0.01);
  // Keep the shape: widen whichever side is short for the box's aspect (width / height).
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  const cx = ((b.east + b.west) / 2) * k;
  const cy = midLat;
  const inner = 1 - margin * 2;
  return (p: LatLng) => ({
    x: 0.5 + ((p.lng * k - cx) / w) * inner,
    y: 0.5 - ((p.lat - cy) / h) * inner,
  });
}

/** Places grouped by town for the offline list ("Lisbon · 6 places"), biggest first. */
export function byTown(places: MapPlace[]) {
  const groups = new Map<string, MapPlace[]>();
  for (const p of places) {
    const town = shortArea(p.address) ?? "Other places";
    groups.set(town, [...(groups.get(town) ?? []), p]);
  }
  return [...groups.entries()]
    .map(([town, list]) => ({ town, places: list }))
    .sort((a, b) => b.places.length - a.places.length || a.town.localeCompare(b.town));
}

/** Itinerary order: scheduled pins by date and time, then ideas by name. */
export function sortPlaces(places: MapPlace[]) {
  return [...places].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "item" ? -1 : 1;
    if (a.kind === "item")
      return (
        (a.startDate ?? "").localeCompare(b.startDate ?? "") ||
        (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
        a.name.localeCompare(b.name)
      );
    return a.name.localeCompare(b.name);
  });
}

/**
 * Groups points closer than `radius` (in the same units as x/y) so pins don't
 * stack; each group is drawn as one bubble. Greedy, in the given order.
 */
export function cluster<T extends { x: number; y: number }>(points: T[], radius: number): T[][] {
  const groups: { cx: number; cy: number; items: T[] }[] = [];
  for (const p of points) {
    const g = groups.find((g) => Math.hypot(g.cx - p.x, g.cy - p.y) < radius);
    if (!g) {
      groups.push({ cx: p.x, cy: p.y, items: [p] });
      continue;
    }
    g.items.push(p);
    g.cx = g.items.reduce((s, i) => s + i.x, 0) / g.items.length;
    g.cy = g.items.reduce((s, i) => s + i.y, 0) / g.items.length;
  }
  return groups.map((g) => g.items);
}
