type YearTrip = { startDate: string | null; endDate: string | null; spent: number };

const DAY = 86_400_000;

/** Year header (F5, P-Year): "2 trips · 10 days · $1,937 logged". */
export function yearSummary(trips: YearTrip[]) {
  let days = 0;
  let spent = 0;
  for (const t of trips) {
    spent += t.spent;
    if (!t.startDate) continue;
    const end = t.endDate ?? t.startDate;
    days += Math.round((Date.parse(end) - Date.parse(t.startDate)) / DAY) + 1;
  }
  return { trips: trips.length, days, spent };
}

const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

/** Dated trips grouped under their start month, in date order. */
export function groupByMonth<T extends YearTrip>(trips: T[]) {
  const dated = trips
    .filter((t): t is T & { startDate: string } => !!t.startDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const groups: { key: string; month: string; trips: T[] }[] = [];
  for (const trip of dated) {
    const key = trip.startDate.slice(0, 7);
    let group = groups.at(-1);
    if (group?.key !== key) {
      group = { key, month: monthName.format(new Date(`${key}-01T00:00:00Z`)), trips: [] };
      groups.push(group);
    }
    group.trips.push(trip);
  }
  return groups;
}
