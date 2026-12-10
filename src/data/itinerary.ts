import "server-only";
import { asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import type { CalendarItem } from "@/lib/itinerary";

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

/** A trip's itinerary items for the calendar, plus how many ideas could be scheduled. */
export async function getItinerary(tripId: string) {
  await requireOwner();
  const i = schema.itineraryItem;
  const [rows, [ideas]] = await Promise.all([
    db()
      .select({
        id: i.id,
        title: i.title,
        category: i.category,
        startDate: i.startDate,
        endDate: i.endDate,
        startTime: i.startTime,
        endTime: i.endTime,
        allDay: i.allDay,
        timeZone: i.timeZone,
        endTimeZone: i.endTimeZone,
        placeName: schema.place.name,
        placeAddress: schema.place.address,
        status: schema.idea.status,
      })
      .from(i)
      .leftJoin(schema.place, eq(schema.place.id, i.placeId))
      .leftJoin(schema.idea, eq(schema.idea.id, i.ideaId))
      .where(eq(i.tripId, tripId))
      .orderBy(asc(i.startDate), asc(i.startTime), asc(i.title)),
    db().select({ n: count() }).from(schema.idea).where(eq(schema.idea.tripId, tripId)),
  ]);

  const items: CalendarItem[] = rows.map(({ placeName, placeAddress, ...r }) => ({
    ...r,
    startTime: hhmm(r.startTime),
    endTime: hhmm(r.endTime),
    where: placeAddress ?? placeName,
  }));
  return { items, ideaCount: ideas.n };
}
