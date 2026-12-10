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
