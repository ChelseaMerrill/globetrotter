import "server-only";
import { asc, count, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { cache } from "react";
import { requireOwner } from "@/lib/auth-guard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isTripId = (id: string) => UUID.test(id);

export type TripWithTravelers = typeof schema.trip.$inferSelect & {
  travelers: (typeof schema.traveler.$inferSelect)[];
};

/** One trip and its travelers; shared by the trip layout and its pages within a request. */
export const getTrip = cache(async function getTrip(id: string): Promise<TripWithTravelers | null> {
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
});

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

/** How many costs (paid or shared) and payments each traveler is on, for Trip settings. */
export async function travelerUsage(tripId: string) {
  await requireOwner();
  // Spelled out in SQL: in a one-table select Drizzle drops the table name from columns,
  // which would make "id" inside the subqueries mean the cost's or payment's own id.
  const rows = await db()
    .select({
      id: schema.traveler.id,
      costs: sql<number>`(select count(*)::int from cost c where c.paid_by = traveler.id
        or exists (select 1 from cost_share s where s.cost_id = c.id and s.traveler_id = traveler.id))`,
      payments: sql<number>`(select count(*)::int from payment p
        where p.from_traveler = traveler.id or p.to_traveler = traveler.id)`,
    })
    .from(schema.traveler)
    .where(eq(schema.traveler.tripId, tripId));
  return new Map(rows.map((r) => [r.id, { costs: Number(r.costs), payments: Number(r.payments) }]));
}
