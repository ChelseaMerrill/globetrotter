import {
  dayZones,
  eachDate,
  fromMinutes,
  isBanner,
  segmentsOn,
  toMinutes,
  type CalendarItem,
} from "./itinerary";
import { shortArea } from "./places";

/* ---------- Scheduling an idea (F10, P-Schedule) ---------- */

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "9:30 AM" / "19:00" / "12 PM" → minutes from midnight. */
function clock(text: string): number | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([AP]M)?$/i.exec(text.trim().replace(/ | /g, " "));
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ampm = m[3]?.toUpperCase();
  if (ampm === "AM" && h === 12) h = 0;
  if (ampm === "PM" && h !== 12) h += 12;
  if (h > 24 || min > 59) return null;
  return h * 60 + min;
}

/**
 * One day's opening hours from Google's weekday line: open ranges in minutes
 * (closing after midnight runs to 24:00), "closed", or null when unreadable.
 */
export function openRanges(line: string): [number, number][] | "closed" | null {
  const body = line.slice(line.indexOf(":") + 1).trim();
  if (/^closed$/i.test(body)) return "closed";
  if (/open 24 hours/i.test(body)) return [[0, 24 * 60]];
  const ranges: [number, number][] = [];
  for (const part of body.split(",")) {
    const [a, b] = part.split(/\s*[–-]\s*/);
    if (!a || !b) return null;
    // "9:30 – 11:00 AM": the meridiem on the end applies to both.
    const suffix = /([AP]M)$/i.exec(b.trim())?.[1];
    const open = clock(/[AP]M$/i.test(a.trim()) || !suffix ? a : `${a} ${suffix}`);
    const close = clock(b);
    if (open === null || close === null) return null;
    ranges.push([open, close <= open ? 24 * 60 : close]);
  }
  return ranges.length ? ranges : null;
}

const hm = (m: number) => (m >= 24 * 60 ? "24:00" : fromMinutes(m));

export type OpenCheck =
  { state: "open"; text: string } | { state: "outside"; text: string } | { state: "closed" } | null;

/** Whether the place is open for the whole of start–end on `date` ("YYYY-MM-DD"). */
export function openCheck(
  hours: readonly string[] | null,
  date: string,
  start: string,
  end: string,
): OpenCheck {
  if (!hours?.length) return null;
  const day = weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()];
  const line = hours.find((h) => h.startsWith(`${day}:`));
  if (!line) return null;
  const ranges = openRanges(line);
  if (ranges === "closed") return { state: "closed" };
  if (!ranges) return null;
  const s = toMinutes(start);
  const e = end ? (toMinutes(end) <= s ? 24 * 60 : toMinutes(end)) : s;
  const text = ranges.map(([a, b]) => `${hm(a)}–${hm(b)}`).join(", ");
  const fits = ranges.some(([a, b]) => s >= a && e <= b);
  return { state: fits ? "open" : "outside", text };
}

/** Timed items on `date` that overlap start–end (all-day and multi-day banners don't count). */
export function clashes(items: CalendarItem[], date: string, start: string, end: string) {
  const s = toMinutes(start);
  const e = end && toMinutes(end) > s ? toMinutes(end) : Math.min(24 * 60, s + 60);
  return segmentsOn(
    items.filter((i) => !isBanner(i)),
    date,
  )
    .filter((seg) => seg.start < e && seg.end > s)
    .map((seg) => seg.item);
}

export type ScheduleDay = { date: string; zone: string; city: string | null };

/**
 * The trip's days for the day picker: each with the zone its times are in and,
 * when a lodging booking covers that night, the town you're staying in.
 */
export function scheduleDays(
  items: CalendarItem[],
  start: string,
  end: string,
  tripZone: string,
): ScheduleDay[] {
  const dates = eachDate(start, end);
  const zones = dayZones(items, dates, tripZone);
  const stays = items.filter((i) => i.category === "lodging" && i.endDate > i.startDate);
  return dates.map((date, n) => {
    // The night of `date`; on the last day, the night before.
    const stay =
      stays.find((i) => i.startDate <= date && date < i.endDate) ??
      stays.find((i) => i.endDate === date);
    return { date, zone: zones[n], city: shortArea(stay?.where ?? null) };
  });
}
