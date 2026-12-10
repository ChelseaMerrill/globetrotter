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
