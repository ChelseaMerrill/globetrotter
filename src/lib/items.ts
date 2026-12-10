import { placeCategories, type PlaceCategory } from "./categories";
import { isIsoDate, isTimeZone } from "./trips";

/** Raw values from the add/edit item sheet (F11). */
export type ItemInput = {
  title: string;
  category: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  timeZone: string;
  endTimeZone: string;
  notes: string;
  ideaId: string;
};

export type ValidItem = {
  title: string;
  category: PlaceCategory;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  timeZone: string;
  endTimeZone: string | null;
  notes: string | null;
  ideaId: string | null;
};

export type ItemErrors = Partial<Record<keyof ItemInput, string>>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_TITLE = 120;
export const MAX_NOTES = 2000;

/**
 * Validates an itinerary item. Times are wall-clock in their zones, so an end
 * earlier than the start is only an error on the same day in the same zone
 * (a flight may land "before" it took off).
 */
export function parseItemInput(
  raw: ItemInput,
): { ok: true; value: ValidItem } | { ok: false; errors: ItemErrors } {
  const errors: ItemErrors = {};
  const title = raw.title.trim().replace(/\s+/g, " ");
  if (!title) errors.title = "Give it a name, like “Belém Tower”.";
  else if (title.length > MAX_TITLE) errors.title = `Keep it under ${MAX_TITLE} characters.`;

  const category = (raw.category in placeCategories ? raw.category : "other") as PlaceCategory;

  if (!isIsoDate(raw.startDate)) errors.startDate = "Pick a date.";
  const endDate = raw.endDate || raw.startDate;
  if (!isIsoDate(endDate)) errors.endDate = "Pick an end date.";
  else if (isIsoDate(raw.startDate) && endDate < raw.startDate)
    errors.endDate = "Ends before it starts.";

  const timeZone = raw.timeZone;
  if (!isTimeZone(timeZone)) errors.timeZone = "Pick a time zone.";
  const endTimeZone = raw.endTimeZone && raw.endTimeZone !== timeZone ? raw.endTimeZone : null;
  if (endTimeZone && !isTimeZone(endTimeZone)) errors.endTimeZone = "Pick a time zone.";

  let startTime: string | null = null;
  let endTime: string | null = null;
  if (!raw.allDay) {
    if (!TIME.test(raw.startTime)) errors.startTime = "Pick a start time, or choose All day.";
    else startTime = raw.startTime;
    if (raw.endTime) {
      if (!TIME.test(raw.endTime)) errors.endTime = "Pick an end time.";
      else endTime = raw.endTime;
    }
    if (
      startTime &&
      endTime &&
      !endTimeZone &&
      endDate === raw.startDate &&
      endTime !== "00:00" &&
      endTime <= startTime
    ) {
      errors.endTime = "Ends before it starts. For overnight plans, set the end date.";
    }
  }

  const notes = raw.notes.trim();
  if (notes.length > MAX_NOTES) errors.notes = `Keep notes under ${MAX_NOTES} characters.`;
  const ideaId = UUID.test(raw.ideaId) ? raw.ideaId : null;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      category,
      startDate: raw.startDate,
      endDate,
      allDay: raw.allDay,
      startTime,
      endTime,
      timeZone,
      // All-day items have no times, so no zone change either.
      endTimeZone: raw.allDay ? null : endTimeZone,
      notes: notes || null,
      ideaId,
    },
  };
}

/** Tapping an empty slot: start at the half hour tapped, end an hour later (capped at midnight). */
export function slotTimes(minutes: number): { start: string; end: string } {
  const start = Math.max(0, Math.min(23 * 60 + 30, Math.floor(minutes / 30) * 30));
  const end = Math.min(24 * 60 - 1, start + 60);
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return { start: hhmm(start), end: end === 24 * 60 - 1 ? "00:00" : hhmm(end) };
}

/* ---------- Booking details (F13) ---------- */

export type ItemLink = { label: string; url: string };
export const MAX_LINKS = 10;
export const MAX_CONFIRMATION = 80;

/**
 * Booking links from paired label/URL boxes. Blank rows are skipped; a missing
 * "https://" is added; a missing label becomes the site's name.
 */
export function parseLinks(
  labels: string[],
  urls: string[],
): { ok: true; value: ItemLink[] } | { ok: false; error: string } {
  const out: ItemLink[] = [];
  for (let i = 0; i < Math.max(labels.length, urls.length); i++) {
    const label = (labels[i] ?? "").trim();
    let url = (urls[i] ?? "").trim();
    if (!url) {
      if (label) return { ok: false, error: `Add the web address for “${label}”.` };
      continue;
    }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { ok: false, error: `“${urls[i].trim()}” isn’t a web address.` };
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, error: "Links must start with https:// or http://." };
    }
    out.push({
      label: label.slice(0, 80) || parsed.hostname.replace(/^www\./, ""),
      url: parsed.href,
    });
  }
  if (out.length > MAX_LINKS) return { ok: false, error: `Up to ${MAX_LINKS} links.` };
  return { ok: true, value: out };
}

/** Google Maps directions to the place: by coordinates when known, else by name or address. */
export function navigateUrl(place: { lat?: number | null; lng?: number | null; query: string }) {
  const destination =
    place.lat != null && place.lng != null ? `${place.lat},${place.lng}` : place.query;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/* ---------- Attachments (F14) ---------- */

export const ATTACHMENT_TYPES = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
} as const;
/** Server Action bodies are capped at 4 MB (next.config.ts). */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024 - 64 * 1024;

export function checkAttachment(file: { type: string; size: number }): string | null {
  if (!(file.type in ATTACHMENT_TYPES)) return "Attach a PDF or a photo (JPEG, PNG or WebP).";
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_ATTACHMENT_BYTES) return "That file is too large (4 MB at most).";
  return null;
}

/** "PDF · 240 KB". */
export function attachmentInfo(mimeType: string, size: number): string {
  const kind = ATTACHMENT_TYPES[mimeType as keyof typeof ATTACHMENT_TYPES] ?? "File";
  const kb = size / 1024;
  const amount = kb < 1000 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
  return `${kind} · ${amount}`;
}

/** A file name safe to store and to send back in Content-Disposition. */
export function safeFileName(name: string): string {
  const clean = name
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/^[.-]+/, "")
    .slice(-100);
  return clean || "file";
}
