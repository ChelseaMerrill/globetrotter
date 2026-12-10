import "server-only";
import { asc, count, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isTripId = (id: string) => UUID.test(id);

export type TripWithTravelers = typeof schema.trip.$inferSelect & {
  travelers: (typeof schema.traveler.$inferSelect)[];
};

export async function getTrip(id: string): Promise<TripWithTravelers | null> {
  await requireOwner();
  if (!isTripId(id)) return null;
  const [trip] = await db().select().from(schema.trip).where(eq(schema.trip.id, id)).limit(1);
  if (!trip) return null;
  const travelers = await db()
    .select()
    .from(schema.traveler)
    .where(eq(schema.traveler.tripId, id))
    .orderBy(asc(schema.traveler.sortOrder));
  return { ...trip, travelers };
}

/** Trips filed under a year, dated ones first by start date. */
export async function listTripsForYear(year: number) {
  await requireOwner();
  const trips = await db()
    .select()
    .from(schema.trip)
    .where(eq(schema.trip.year, year))
    .orderBy(asc(schema.trip.startDate), asc(schema.trip.createdAt));
  return [...trips.filter((t) => t.startDate), ...trips.filter((t) => !t.startDate)];
}

/** What deleting a trip removes, for the confirmation ("7 itinerary items, 6 ideas…"). */
export async function tripContents(tripId: string) {
  await requireOwner();
  const items = await db()
    .select({ id: schema.itineraryItem.id })
    .from(schema.itineraryItem)
    .where(eq(schema.itineraryItem.tripId, tripId));
  const itemIds = items.map((i) => i.id);
  const [[ideas], [costs], [attachments]] = await Promise.all([
    db().select({ n: count() }).from(schema.idea).where(eq(schema.idea.tripId, tripId)),
    db().select({ n: count() }).from(schema.cost).where(eq(schema.cost.tripId, tripId)),
    itemIds.length
      ? db()
          .select({ n: count() })
          .from(schema.attachment)
          .where(inArray(schema.attachment.itemId, itemIds))
      : Promise.resolve([{ n: 0 }]),
  ]);
  return { items: items.length, ideas: ideas.n, costs: costs.n, attachments: attachments.n };
}
