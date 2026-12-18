import { isValidYear } from "./years";

/** Raw values from the New trip form. */
export type TripInput = {
  title: string;
  /** Destinations picked from Places, or plain names typed in. */
  destinations: (string | TripDestination)[];
  dateMode: "dates" | "undated";
  startDate: string;
  endDate: string;
  year: string;
  /** Other travelers' names; "Me" is always added. */
  travelers: string[];
  timeZone: string;
};

/** A trip destination: a name, plus Places details when it was picked from search. */
export type TripDestination = {
  googlePlaceId?: string;
  name: string;
  country?: string;
  lat?: number;
  lng?: number;
  /** The place's IANA zone, from Places. */
  timeZone?: string;
};

export type ValidTrip = {
  title: string;
  destinations: TripDestination[];
  startDate: string | null;
  endDate: string | null;
  year: number;
  travelers: string[];
  timeZone: string;
};

export type TripErrors = Partial<Record<keyof TripInput, string>>;

export const MAX_TRAVELERS = 15;

/** A real calendar date in YYYY-MM-DD form. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value.length > 0;
  } catch {
    return false;
  }
}

/** Trims, drops blanks and case-insensitive repeats, keeping the first spelling. */
function tidyNames(names: string[], exclude: string[] = []): string[] {
  const seen = new Set(exclude.map((n) => n.toLowerCase()));
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

/** Keeps each destination's name tidy and only the Places details that look right. */
function tidyDestinations(list: (string | TripDestination)[]): TripDestination[] {
  const seen = new Set<string>();
  const out: TripDestination[] = [];
  for (const raw of list) {
    const d: Partial<TripDestination> = typeof raw === "string" ? { name: raw } : raw;
    const name = String(d.name ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 120);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const kept: TripDestination = { name };
    if (typeof d.googlePlaceId === "string" && /^[\w-]{1,300}$/.test(d.googlePlaceId))
      kept.googlePlaceId = d.googlePlaceId;
    if (typeof d.country === "string" && d.country.trim())
      kept.country = d.country.trim().slice(0, 80);
    if (isCoord(d.lat, 90) && isCoord(d.lng, 180)) {
      kept.lat = d.lat;
      kept.lng = d.lng;
    }
    if (typeof d.timeZone === "string" && isTimeZone(d.timeZone)) kept.timeZone = d.timeZone;
    out.push(kept);
  }
  return out;
}

const isCoord = (v: unknown, limit: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limit;

/**
 * A destination from the form: JSON from a Places pick, else the plain name.
 * Anything that isn't a destination object is read as a name.
 */
export function readDestinationField(value: string): string | TripDestination {
  if (!value.startsWith("{")) return value;
  try {
    const d = JSON.parse(value) as unknown;
    if (d && typeof d === "object" && typeof (d as TripDestination).name === "string")
      return d as TripDestination;
  } catch {}
  return value;
}

/** Validates the New trip form (F6). The year rule: start date's year, else the picked year. */
export function parseTripInput(
  input: TripInput,
): { ok: true; value: ValidTrip } | { ok: false; errors: TripErrors } {
  const errors: TripErrors = {};

  const title = input.title.trim().replace(/\s+/g, " ");
  if (!title) errors.title = "Give the trip a name.";
  else if (title.length > 120) errors.title = "Keep the name under 120 characters.";

  const destinations = tidyDestinations(input.destinations);

  let startDate: string | null = null;
  let endDate: string | null = null;
  let year = 0;
  if (input.dateMode === "dates") {
    if (!isIsoDate(input.startDate)) {
      errors.startDate = "Pick a start date, or choose “No dates yet”.";
    } else {
      startDate = input.startDate;
      endDate = input.endDate ? input.endDate : startDate;
      year = Number(startDate.slice(0, 4));
      if (!isIsoDate(endDate)) errors.endDate = "Pick an end date.";
      else if (endDate < startDate) errors.endDate = "The end date is before the start date.";
      else if (!isValidYear(year)) errors.startDate = "Pick a date between 1950 and 2100.";
    }
  } else {
    year = /^\d{4}$/.test(input.year.trim()) ? Number(input.year.trim()) : NaN;
    if (!isValidYear(year)) errors.year = "Pick a year.";
  }

  const travelers = tidyNames(input.travelers, ["Me"]).map((n) => n.slice(0, 40));
  if (travelers.length > MAX_TRAVELERS)
    errors.travelers = `Up to ${MAX_TRAVELERS} travelers besides you.`;

  if (!isTimeZone(input.timeZone)) errors.timeZone = "Pick a time zone.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { title, destinations, startDate, endDate, year, travelers, timeZone: input.timeZone },
  };
}

/** "10 days · will be filed under 2027", or null without a valid range. */
export function tripLengthText(startDate: string, endDate: string): string | null {
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || endDate < startDate) return null;
  const days = Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) + 1;
  return `${days} ${days === 1 ? "day" : "days"} · will be filed under ${startDate.slice(0, 4)}`;
}

/**
 * A traveler's name when adding or renaming (F31): trimmed, 1–40 characters,
 * not "Me" and not another traveler's name on the trip (any case).
 */
export function checkTravelerName(
  raw: string,
  otherNames: string[],
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Enter a name." };
  if (name.length > 40) return { ok: false, error: "Keep names under 40 characters." };
  const taken = ["Me", ...otherNames].some((n) => n.toLowerCase() === name.toLowerCase());
  if (taken) return { ok: false, error: `${name} is already on this trip.` };
  return { ok: true, name };
}

/** Why a traveler can't be removed, or null when they can. Money they're part of stays exact. */
export function removalBlocker(
  name: string,
  usage: { costs: number; payments: number } | undefined,
): string | null {
  if (!usage || (usage.costs === 0 && usage.payments === 0)) return null;
  const parts = [
    usage.costs && `${usage.costs} ${usage.costs === 1 ? "cost" : "costs"}`,
    usage.payments && `${usage.payments} ${usage.payments === 1 ? "payment" : "payments"}`,
  ].filter(Boolean);
  return `${name} is on ${parts.join(" and ")}. Take them off those first, so balances stay right.`;
}

/** A trip's destination zones, once each, named by their cities: for zone pickers. */
export function destinationZones(destinations: { name: string; timeZone?: string }[]) {
  const out: { zone: string; label: string }[] = [];
  for (const d of destinations) {
    if (!d.timeZone) continue;
    const city = d.name.split(", ")[0];
    const seen = out.find((z) => z.zone === d.timeZone);
    if (seen) seen.label += `, ${city}`;
    else out.push({ zone: d.timeZone, label: city });
  }
  return out;
}
