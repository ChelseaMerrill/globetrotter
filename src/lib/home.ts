import type { TripStatus } from "@/components/ui";

/** What Home needs from a trip (F2, F3). Dates are YYYY-MM-DD. */
export type HomeTrip = {
  id: string;
  startDate: string | null;
  endDate: string | null;
  year: number;
  timeZone: string;
  createdAt: Date;
  destinations: { name: string; country?: string }[];
  /** Saved costs, in home-currency minor units. */
  spent: number;
};

export type StatusInfo = { status: TripStatus; label: string; day?: number };

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** Today's date (YYYY-MM-DD) in a time zone. */
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

/** Status from dates, as of `today` in the trip's own zone. */
export function tripStatus(
  trip: Pick<HomeTrip, "startDate" | "endDate">,
  today: string,
): StatusInfo {
  if (!trip.startDate) return { status: "someday", label: "Someday" };
  const end = trip.endDate ?? trip.startDate;
  if (today < trip.startDate) {
    const n = daysBetween(today, trip.startDate);
    return {
      status: "upcoming",
      label: n === 1 ? "Tomorrow" : `In ${n.toLocaleString("en-US")} days`,
    };
  }
  if (today <= end) {
    const day = daysBetween(trip.startDate, today) + 1;
    return { status: "now", label: `Day ${day} of ${daysBetween(trip.startDate, end) + 1}`, day };
  }
  return { status: "past", label: "Past" };
}

export type ArrangedTrip<T extends HomeTrip> = T & { status: StatusInfo };

/**
 * Home ordering: in-progress trips, then upcoming by start date ("Coming
 * up"); undated trips by year ("Someday"); past trips newest first.
 */
export function arrangeTrips<T extends HomeTrip>(trips: T[], now: Date) {
  const withStatus = trips.map((t) => ({ ...t, status: tripStatus(t, todayIn(t.timeZone, now)) }));
  const by = (s: TripStatus) => withStatus.filter((t) => t.status.status === s);
  const byStart = (a: ArrangedTrip<T>, b: ArrangedTrip<T>) =>
    a.startDate!.localeCompare(b.startDate!);
  return {
    comingUp: [...by("now").sort(byStart), ...by("upcoming").sort(byStart)],
    someday: by("someday").sort(
      (a, b) => a.year - b.year || a.createdAt.getTime() - b.createdAt.getTime(),
    ),
    past: by("past").sort((a, b) =>
      (b.endDate ?? b.startDate!).localeCompare(a.endDate ?? a.startDate!),
    ),
  };
}

/** City and country from a destination; "Lisbon, Portugal" until Places fills `country`. */
export function placeParts(d: { name: string; country?: string }): {
  city: string | null;
  country: string | null;
} {
  const parts = d.name
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const country = d.country ?? (parts.length > 1 ? parts[parts.length - 1] : null);
  const city = parts[0] && parts[0] !== country ? parts[0] : null;
  return { city, country };
}

/**
 * Passport stats. `trips` counts every trip; countries, cities, days and
 * spent count only trips already under way or done ("where you've been").
 */
export function travelStats(trips: HomeTrip[], now: Date) {
  const countries = new Set<string>();
  const cities = new Set<string>();
  let days = 0;
  let spent = 0;
  const perYear = new Map<number, number>();

  for (const t of trips) {
    perYear.set(t.year, (perYear.get(t.year) ?? 0) + 1);
    if (!t.startDate) continue;
    const today = todayIn(t.timeZone, now);
    if (today < t.startDate) continue;

    const end = t.endDate ?? t.startDate;
    days += daysBetween(t.startDate, today < end ? today : end) + 1;
    spent += t.spent;
    for (const d of t.destinations) {
      const { city, country } = placeParts(d);
      if (country) countries.add(country.toLowerCase());
      if (city) cities.add(`${city}|${country ?? ""}`.toLowerCase());
    }
  }

  return {
    trips: trips.length,
    countries: countries.size,
    cities: cities.size,
    days,
    spent,
    perYear: [...perYear].sort((a, b) => a[0] - b[0]).map(([year, n]) => ({ year, trips: n })),
  };
}
