const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" });

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** "Jun 12 – 21, 2027", "Dec 30, 2027 – Jan 2, 2028", or "No dates yet". */
export function formatTripDates(startDate: string | null, endDate: string | null): string {
  if (!startDate) return "No dates yet";
  const f = fmt({ month: "short", day: "numeric", year: "numeric" });
  if (!endDate || endDate === startDate) return f.format(toDate(startDate));
  return f.formatRange(toDate(startDate), toDate(endDate)).replace(/[\u2009\u202f]/g, " ");
}

/** Days a trip spans, counting both ends: Jun 12–21 is 10 days. */
export function tripDays(startDate: string, endDate: string | null): number {
  return (
    Math.round(
      (toDate(endDate ?? startDate).getTime() - toDate(startDate).getTime()) / 86_400_000,
    ) + 1
  );
}

/** Laptop trip header (L-Itinerary): "Sat, Jun 12 – Mon, Jun 21, 2027 · 10 days". */
export function formatTripDatesLong(startDate: string | null, endDate: string | null): string {
  if (!startDate) return "No dates yet";
  const f = fmt({ weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const days = tripDays(startDate, endDate);
  const range =
    !endDate || endDate === startDate
      ? f.format(toDate(startDate))
      : f.formatRange(toDate(startDate), toDate(endDate)).replace(/[  ]/g, " ");
  return `${range} · ${days} ${days === 1 ? "day" : "days"}`;
}
