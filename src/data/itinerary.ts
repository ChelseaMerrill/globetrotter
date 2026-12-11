import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { failIfAsked } from "@/data/faults";
import { requireOwner } from "@/lib/auth-guard";
import type { PlaceCategory } from "@/lib/categories";
import { fileUrl } from "@/lib/files";
import type { CalendarItem, ItemAttachment, ItemCost } from "@/lib/itinerary";

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

/** Ideas not on the calendar yet, for "From your ideas" in the add sheet. */
export type OpenIdea = { id: string; name: string; category: PlaceCategory };

function groupBy<T, K>(rows: T[], key: (r: T) => K) {
  const map = new Map<K, T[]>();
  for (const r of rows) map.set(key(r), [...(map.get(key(r)) ?? []), r]);
  return map;
}

/**
 * A trip's itinerary for the calendar: each item with its booking links,
 * attachments and linked costs (for the detail sheet), plus the ideas that
 * could be scheduled.
 */
export async function getItinerary(tripId: string) {
  await requireOwner();
  await failIfAsked("itinerary");
  const i = schema.itineraryItem;
  const [rows, ideas] = await Promise.all([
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
        notes: i.notes,
        confirmationNo: i.confirmationNo,
        ideaId: i.ideaId,
        placeName: schema.place.name,
        placeAddress: schema.place.address,
        lat: schema.place.lat,
        lng: schema.place.lng,
        status: schema.idea.status,
        ideaName: schema.idea.name,
      })
      .from(i)
      .leftJoin(schema.place, eq(schema.place.id, i.placeId))
      .leftJoin(schema.idea, eq(schema.idea.id, i.ideaId))
      .where(eq(i.tripId, tripId))
      .orderBy(asc(i.startDate), asc(i.startTime), asc(i.title)),
    db()
      .select({ id: schema.idea.id, name: schema.idea.name, category: schema.idea.category })
      .from(schema.idea)
      .where(and(eq(schema.idea.tripId, tripId), eq(schema.idea.status, "idea")))
      .orderBy(asc(schema.idea.name)),
  ]);

  const ids = rows.map((r) => r.id);
  const [links, files, costs] = ids.length
    ? await Promise.all([
        db()
          .select({
            itemId: schema.itemLink.itemId,
            label: schema.itemLink.label,
            url: schema.itemLink.url,
          })
          .from(schema.itemLink)
          .where(inArray(schema.itemLink.itemId, ids))
          .orderBy(asc(schema.itemLink.sortOrder)),
        db()
          .select({
            itemId: schema.attachment.itemId,
            id: schema.attachment.id,
            fileName: schema.attachment.fileName,
            mimeType: schema.attachment.mimeType,
            size: schema.attachment.size,
            pathname: schema.attachment.blobPathname,
          })
          .from(schema.attachment)
          .where(inArray(schema.attachment.itemId, ids))
          .orderBy(asc(schema.attachment.createdAt)),
        db()
          .select({
            itemId: schema.cost.itemId,
            id: schema.cost.id,
            description: schema.cost.description,
            amountHome: schema.cost.amountHome,
            homeCurrency: schema.cost.homeCurrency,
            paidBy: schema.traveler.name,
            people: count(schema.costShare.travelerId),
          })
          .from(schema.cost)
          .innerJoin(schema.traveler, eq(schema.traveler.id, schema.cost.paidBy))
          .leftJoin(schema.costShare, eq(schema.costShare.costId, schema.cost.id))
          .where(inArray(schema.cost.itemId, ids))
          .groupBy(schema.cost.id, schema.traveler.name)
          .orderBy(asc(schema.cost.date)),
      ])
    : [[], [], []];

  const linksBy = groupBy(links, (l) => l.itemId);
  const filesBy = groupBy(files, (f) => f.itemId);
  const costsBy = groupBy(costs, (c) => c.itemId);

  const items: CalendarItem[] = rows.map(({ placeName, placeAddress, ...r }) => ({
    ...r,
    startTime: hhmm(r.startTime),
    endTime: hhmm(r.endTime),
    where: placeAddress ?? placeName,
    links: (linksBy.get(r.id) ?? []).map(({ label, url }) => ({ label, url })),
    attachments: (filesBy.get(r.id) ?? []).map(
      ({ id, fileName, mimeType, size, pathname }): ItemAttachment => ({
        id,
        fileName,
        mimeType,
        size,
        url: fileUrl(pathname),
      }),
    ),
    costs: (costsBy.get(r.id) ?? []).map((c): ItemCost => ({
      id: c.id,
      description: c.description,
      amountHome: c.amountHome,
      homeCurrency: c.homeCurrency,
      paidBy: c.paidBy,
      people: c.people,
    })),
  }));
  return { items, ideas: ideas as OpenIdea[] };
}
