import type { PlaceCategory } from "./categories";

/**
 * Itinerary calendar layout (F11, F12, F15). Pure functions so overnight and
 * cross-zone items can be unit tested.
 *
 * Every time is a wall-clock time in the item's own zone: a 19:40 JFK departure
 * is drawn at 19:40 on the departure day, and its 07:35 Lisbon arrival at 07:35
 * on the next day. Nothing is converted to the viewer's zone.
 */

export type IdeaStatus = "idea" | "planned" | "booked" | "done";

export type CalendarItem = {
  id: string;
  title: string;
  category: PlaceCategory;
  startDate: string;
  endDate: string;
  /** "HH:MM" (seconds are dropped by `toMinutes`). */
  startTime: string | null;
  endTime: string | null;
  allDay: boolean;
  timeZone: string;
  endTimeZone: string | null;
  /** Place address or name, for the third line. */
  where: string | null;
  status: IdeaStatus | null;
  /** For the detail and edit sheets. */
  notes?: string | null;
  ideaId?: string | null;
  ideaName?: string | null;
  confirmationNo?: string | null;
  lat?: number | null;
  lng?: number | null;
  links?: { label: string; url: string }[];
  attachments?: ItemAttachment[];
  costs?: ItemCost[];
};

export type ItemAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  /** App URL of the private file. */
  url: string;
};

export type ItemCost = {
  id: string;
  description: string;
  amountHome: number;
  homeCurrency: string;
  paidBy: string;
  people: number;
};

const DAY = 24 * 60;
/** Shortest block drawn, so a 10-minute item is still tappable. */
export const MIN_BLOCK = 30;

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function addDays(iso: string, n: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}

/** Every date from `start` to `end`, both included. */
export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "09:30:00" → 570. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** 570 → "09:30"; 1440 → "24:00". */
export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * All-day items, items without a start time, and multi-day stays sit in the
 * banner row instead of the time grid.
 */
export function isBanner(item: CalendarItem): boolean {
  return (
    item.allDay || !item.startTime || (item.category === "lodging" && item.endDate > item.startDate)
  );
}

const endZone = (item: CalendarItem) => item.endTimeZone ?? item.timeZone;
const crossesZones = (item: CalendarItem) =>
  !!item.endTimeZone && item.endTimeZone !== item.timeZone;

/* ---------- Banners ---------- */

export type DayBanner = { item: CalendarItem; label: string };

/** "Jun 13–17", "Jun 30 – Jul 2". */
export function shortRange(start: string, end: string): string {
  const f = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  if (start === end) return f.format(toDate(start));
  const range = f.formatRange(toDate(start), toDate(end)).replace(/[\u2009\u202f]/g, " ");
  // Within a month the design closes up the dash: "Jun 13–17".
  return start.slice(0, 7) === end.slice(0, 7) ? range.replace(" – ", "–") : range;
}

/** Banners on one day, with "Jun 13–17 · night 2 of 4" style labels (phone day view). */
export function bannersOn(items: CalendarItem[], date: string): DayBanner[] {
  return items
    .filter((i) => isBanner(i) && i.startDate <= date && date <= i.endDate)
    .map((item) => {
      if (item.startDate === item.endDate) return { item, label: "" };
      const range = shortRange(item.startDate, item.endDate);
      const n = daysBetween(item.startDate, date) + 1;
      const days = daysBetween(item.startDate, item.endDate) + 1;
      if (item.category === "lodging") {
        const nights = days - 1;
        return {
          item,
          label: n > nights ? `${range} · check-out` : `${range} · night ${n} of ${nights}`,
        };
      }
      return { item, label: `${range} · day ${n} of ${days}` };
    });
}

export type BannerSpan = {
  item: CalendarItem;
  /** Index into the visible dates. */
  from: number;
  span: number;
  /** Stacking row, so overlapping banners don't cover each other. */
  row: number;
  label: string;
};

/** Banners across several visible days (laptop week / whole trip), clipped to them. */
export function bannerSpans(items: CalendarItem[], dates: string[]): BannerSpan[] {
  if (!dates.length) return [];
  const first = dates[0];
  const last = dates[dates.length - 1];
  const rowsEnd: number[] = [];
  return items
    .filter((i) => isBanner(i) && i.startDate <= last && i.endDate >= first)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || b.endDate.localeCompare(a.endDate))
    .map((item) => {
      const from = Math.max(0, daysBetween(first, item.startDate));
      const to = Math.min(dates.length - 1, daysBetween(first, item.endDate));
      let row = rowsEnd.findIndex((end) => end < from);
      if (row === -1) row = rowsEnd.length;
      rowsEnd[row] = to;
      const days = daysBetween(item.startDate, item.endDate) + 1;
      const label =
        days === 1
          ? ""
          : item.category === "lodging"
            ? `${shortRange(item.startDate, item.endDate)} · ${days - 1} ${days === 2 ? "night" : "nights"}`
            : `${shortRange(item.startDate, item.endDate)} · ${days} days`;
      return { item, from, span: to - from + 1, row, label };
    });
}

/* ---------- Timed segments ---------- */

export type SegmentKind = "whole" | "start" | "middle" | "end";

export type Segment = {
  item: CalendarItem;
  date: string;
  kind: SegmentKind;
  /** Minutes from local midnight, in `zone`. */
  start: number;
  end: number;
  zone: string;
  /** Side-by-side position among overlapping blocks. */
  lane: number;
  lanes: number;
};

/** Where a timed item starts and ends, as (date, minutes) in its own zones. */
function bounds(item: CalendarItem) {
  const start = toMinutes(item.startTime!);
  if (item.endTime) {
    const end = toMinutes(item.endTime);
    // "22:00 – 00:00" on one day means until midnight.
    if (end === 0 && item.endDate === item.startDate)
      return { start, endDate: item.endDate, end: DAY };
    return { start, endDate: item.endDate, end };
  }
  // No end time: an hour on the day, or until the end of the last day.
  if (item.endDate > item.startDate) return { start, endDate: item.endDate, end: DAY };
  return { start, endDate: item.startDate, end: Math.min(DAY, start + 60) };
}

/** The parts of one timed item that fall on `date`. */
function pieceOn(item: CalendarItem, date: string): Omit<Segment, "lane" | "lanes"> | null {
  const b = bounds(item);
  // An end at or before the start on the same day is a typo; keep the block visible.
  const endDate = b.endDate < item.startDate ? item.startDate : b.endDate;
  if (date < item.startDate || date > endDate) return null;
  // Ending at 00:00 means the previous day was the last one drawn.
  if (date === endDate && date !== item.startDate && b.end === 0) return null;

  const first = date === item.startDate;
  const last = date === endDate || (addDays(date, 1) === endDate && b.end === 0);
  const zone = first ? item.timeZone : endZone(item);
  const kind: SegmentKind = first && last ? "whole" : first ? "start" : last ? "end" : "middle";
  let start = first ? b.start : 0;
  let end = date === endDate ? b.end : DAY;
  if (end - start < MIN_BLOCK) {
    end = Math.min(DAY, start + MIN_BLOCK);
    start = Math.min(start, end - MIN_BLOCK);
  }
  return { item, date, kind, start, end, zone };
}

/**
 * Timed blocks on one day, each given a lane so overlapping items sit side by side
 * (lanes = how many share the widest moment of its overlap group).
 */
export function segmentsOn(items: CalendarItem[], date: string): Segment[] {
  const pieces = items
    .filter((i) => !isBanner(i))
    .map((i) => pieceOn(i, date))
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => a.start - b.start || b.end - a.end || a.item.title.localeCompare(b.item.title));

  const out: Segment[] = [];
  let group: Segment[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  const close = () => {
    for (const s of group) s.lanes = laneEnds.length;
    out.push(...group);
    group = [];
    laneEnds = [];
  };
  for (const p of pieces) {
    if (p.start >= groupEnd) close();
    let lane = laneEnds.findIndex((end) => end <= p.start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = p.end;
    groupEnd = Math.max(groupEnd, p.end);
    group.push({ ...p, lane, lanes: 1 });
  }
  close();
  return out;
}

/** Hours to draw: at least `min`–`max`, widened to fit every block. */
export function hourRange(segments: Segment[], min: number, max: number): [number, number] {
  let from = min;
  let to = max;
  for (const s of segments) {
    from = Math.min(from, Math.floor(s.start / 60));
    to = Math.max(to, Math.ceil(s.end / 60));
  }
  return [Math.max(0, from), Math.min(24, to)];
}

/* ---------- Time zones ---------- */

/**
 * The zone each day's times are in: the zone of its first timed block, else
 * wherever the previous day ended (a flight's arrival zone), starting from the
 * trip's zone.
 */
export function dayZones(items: CalendarItem[], dates: string[], tripZone: string): string[] {
  let carry = tripZone;
  // Days before the visible ones still move the carried zone (e.g. week 2).
  const timed = items.filter((i) => !isBanner(i));
  const before = dates.length ? timed.filter((i) => i.startDate < dates[0]) : [];
  before.sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) || toMinutes(a.startTime!) - toMinutes(b.startTime!),
  );
  for (const i of before) carry = endZone(i);

  return dates.map((date) => {
    const segs = segmentsOn(timed, date);
    if (!segs.length) return carry;
    const zone = segs[0].zone;
    const lastOut = [...segs].sort((a, b) => a.end - b.end || a.start - b.start).at(-1)!;
    carry =
      lastOut.kind === "start" || lastOut.kind === "whole" ? endZone(lastOut.item) : lastOut.zone;
    return zone;
  });
}

const abbrCache = new Map<string, string>();

/** "EDT", "WEST", "CEST"; falls back to "GMT+9" where no common abbreviation exists. */
export function zoneAbbr(zone: string, date: string): string {
  const key = `${zone}|${date}`;
  const hit = abbrCache.get(key);
  if (hit) return hit;
  const at = new Date(`${date}T12:00:00Z`);
  const part = (locale: string) =>
    new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? zone;
  let abbr = part("en-US");
  if (/^GMT[+-]/.test(abbr)) {
    const gb = part("en-GB");
    if (!/^GMT[+-]/.test(gb)) abbr = gb;
  }
  abbrCache.set(key, abbr);
  return abbr;
}

/** "America/New_York" → "New York"; "UTC" stays. */
export function zoneCity(zone: string): string {
  return zone.split("/").at(-1)!.replace(/_/g, " ");
}

/* ---------- Labels ---------- */

/**
 * The block's time line. Same zone: "10:00 – 11:30". Overnight: "22:00 – 07:00 (+1)".
 * Across zones: "19:40 EDT → 07:35 WEST (+1)".
 */
export function itemTimeText(item: CalendarItem, compact = false): string {
  if (!item.startTime) return "";
  const dash = compact ? "–" : " – ";
  const start = fromMinutes(toMinutes(item.startTime));
  if (!item.endTime) return start;
  const end = fromMinutes(toMinutes(item.endTime));
  const plus = daysBetween(item.startDate, item.endDate);
  const extra = plus > 0 ? ` (+${plus})` : "";
  if (crossesZones(item)) {
    return `${start} ${zoneAbbr(item.timeZone, item.startDate)} → ${end} ${zoneAbbr(endZone(item), item.endDate)}${extra}`;
  }
  return `${start}${dash}${end}${extra}`;
}

/** One day's piece of a block that spans days (laptop grid): "19:40 EDT", "→ 07:35 WEST". */
export function segmentTimeText(seg: Segment): string {
  const { item } = seg;
  if (seg.kind === "whole") return itemTimeText(item, true);
  const tag = crossesZones(item) ? ` ${zoneAbbr(seg.zone, seg.date)}` : "";
  if (seg.kind === "start") return `${fromMinutes(seg.start)}${tag} →`;
  if (seg.kind === "end") return `→ ${fromMinutes(seg.end)}${tag}`;
  return "All day";
}

/** Should the block carry a zone tag? When it crosses zones or isn't in the day's zone. */
export function showZoneTag(seg: Segment, dayZone: string): boolean {
  return crossesZones(seg.item) || seg.zone !== dayZone;
}

/** Which day the phone opens on: today during the trip, else the first day. */
export function initialDay(dates: string[], today: string, asked?: string): string {
  if (asked && dates.includes(asked)) return asked;
  if (dates.includes(today)) return today;
  return dates[0];
}

/** Laptop week pages: the trip in 7-day chunks from its first day. */
export function weekOf(dates: string[], date: string): string[] {
  const i = Math.max(0, dates.indexOf(date));
  const start = Math.floor(i / 7) * 7;
  return dates.slice(start, start + 7);
}

/** Minutes past local midnight in `zone` right now, for the now line. */
export function minutesIn(zone: string, now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/**
 * Phone day hours: from two hours before the first block (S-Itinerary starts an
 * evening-flight day mid-afternoon), at least eight hours, 08–20 when empty.
 */
export function dayHours(segments: Segment[]): [number, number] {
  if (!segments.length) return [8, 20];
  const first = Math.min(...segments.map((s) => s.start));
  const last = Math.max(...segments.map((s) => s.end));
  const from = Math.max(0, Math.min(16, Math.floor(first / 60) - 2));
  return [from, Math.min(24, Math.max(Math.ceil(last / 60), from + 8))];
}

/**
 * The detail sheet's "when" line (P-ItemDetail): "Tue, Jun 15 · 09:00 – 17:00 · Lisbon time",
 * "Sat, Jun 12 · 19:40 EDT → Sun, Jun 13 · 07:35 WEST", "Sun, Jun 13 – Thu, Jun 17 · All day".
 */
export function whenText(item: CalendarItem): string {
  const day = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));
  const multi = item.endDate > item.startDate;
  if (isBanner(item) && !(item.category === "lodging" && item.startTime)) {
    return `${multi ? `${day(item.startDate)} – ${day(item.endDate)}` : day(item.startDate)} · All day`;
  }
  const start = fromMinutes(toMinutes(item.startTime!));
  const end = item.endTime ? fromMinutes(toMinutes(item.endTime)) : null;
  if (crossesZones(item) || multi) {
    const tag = (zone: string, date: string) =>
      crossesZones(item) ? ` ${zoneAbbr(zone, date)}` : "";
    const from = `${day(item.startDate)} · ${start}${tag(item.timeZone, item.startDate)}`;
    if (!end) return `${from} – ${day(item.endDate)}`;
    return `${from} → ${day(item.endDate)} · ${end}${tag(endZone(item), item.endDate)}`;
  }
  const time = end ? `${start} – ${end}` : start;
  return `${day(item.startDate)} · ${time} · ${zoneCity(item.timeZone)} time`;
}
