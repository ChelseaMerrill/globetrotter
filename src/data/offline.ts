import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { offlineTrips, offlineUrls } from "@/lib/offline";

/** The pages and files of upcoming trips that the service worker keeps for offline use (F30). */
export async function getOfflineUrls(): Promise<string[]> {
  await requireOwner();
  const t = schema.trip;
  const all = await db()
    .select({
      id: t.id,
      year: t.year,
      startDate: t.startDate,
      endDate: t.endDate,
      timeZone: t.timeZone,
      coverBlob: t.coverBlob,
    })
    .from(t)
    .where(isNotNull(t.startDate));
  const trips = offlineTrips(all, new Date());
  const ids = trips.map((trip) => trip.id);
  if (ids.length === 0) return offlineUrls({ trips, attachments: [], receipts: [] });

  const [attachments, receipts, ideas] = await Promise.all([
    db()
      .select({
        tripId: schema.itineraryItem.tripId,
        pathname: schema.attachment.blobPathname,
        fileName: schema.attachment.fileName,
      })
      .from(schema.attachment)
      .innerJoin(schema.itineraryItem, eq(schema.itineraryItem.id, schema.attachment.itemId))
      .where(inArray(schema.itineraryItem.tripId, ids)),
    db()
      .select({ tripId: schema.cost.tripId, pathname: schema.cost.receiptBlob })
      .from(schema.cost)
      .where(and(inArray(schema.cost.tripId, ids), isNotNull(schema.cost.receiptBlob))),
    db()
      .select({ tripId: schema.idea.tripId, id: schema.idea.id })
      .from(schema.idea)
      .where(inArray(schema.idea.tripId, ids)),
  ]);

  return offlineUrls({
    trips,
    attachments,
    receipts: receipts.map((r) => ({ tripId: r.tripId, pathname: r.pathname! })),
    ideas,
  });
}
