import { isValidYear } from "./years";

/** Raw values from the New trip form. */
export type TripInput = {
  title: string;
  /** Destination names. Google Places details arrive with the Places key. */
  destinations: string[];
  dateMode: "dates" | "undated";
  startDate: string;
  endDate: string;
  year: string;
  /** Other travelers' names; "Me" is always added. */
  travelers: string[];
  timeZone: string;
};

export type ValidTrip = {
  title: string;
  destinations: { name: string }[];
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

/** Validates the New trip form (F6). The year rule: start date's year, else the picked year. */
export function parseTripInput(
  input: TripInput,
): { ok: true; value: ValidTrip } | { ok: false; errors: TripErrors } {
  const errors: TripErrors = {};

  const title = input.title.trim().replace(/\s+/g, " ");
  if (!title) errors.title = "Give the trip a name.";
  else if (title.length > 120) errors.title = "Keep the name under 120 characters.";

  const destinations = tidyNames(input.destinations).map((name) => ({ name: name.slice(0, 120) }));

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
