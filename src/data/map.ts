import "server-only";
import { and, asc, eq, isNotNull, notExists } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { failIfAsked } from "./faults";
import type { MapPlace } from "@/lib/map";
import { isTripId } from "./trips";

/**
 * A trip's pins (F26): itinerary items at a known place, and ideas with a
 * place that aren't on the itinerary yet. Scheduled ideas show as their item.
 */
export async function getMapPlaces(tripId: string): Promise<MapPlace[]> {
  await requireOwner();
  await failIfAsked("map");
  if (!isTripId(tripId)) return [];
  const i = schema.itineraryItem;
  const p = schema.place;
  const placeCols = {
    lat: p.lat,
    lng: p.lng,
    address: p.address,
    photoRef: p.photoRef,
    googlePlaceId: p.googlePlaceId,
  };
  const [items, ideas] = await Promise.all([
    db()
      .select({
        id: i.id,
        name: i.title,
        category: i.category,
        startDate: i.startDate,
        endDate: i.endDate,
        startTime: i.startTime,
        allDay: i.allDay,
        notes: i.notes,
        ...placeCols,
      })
      .from(i)
      .innerJoin(p, eq(p.id, i.placeId))
      .where(and(eq(i.tripId, tripId), isNotNull(p.lat), isNotNull(p.lng)))
      .orderBy(asc(i.startDate), asc(i.startTime)),
    db()
      .select({
        id: schema.idea.id,
        name: schema.idea.name,
        category: schema.idea.category,
        notes: schema.idea.notes,
        ...placeCols,
      })
      .from(schema.idea)
      .innerJoin(p, eq(p.id, schema.idea.placeId))
      .where(
        and(
          eq(schema.idea.tripId, tripId),
          isNotNull(p.lat),
          isNotNull(p.lng),
          notExists(db().select({ one: i.id }).from(i).where(eq(i.ideaId, schema.idea.id))),
        ),
      )
      .orderBy(asc(schema.idea.name)),
  ]);
  return [
    ...items.map((r) => ({
      ...r,
      kind: "item" as const,
      lat: r.lat!,
      lng: r.lng!,
      startTime: r.startTime?.slice(0, 5) ?? null,
    })),
    ...ideas.map((r) => ({
      ...r,
      kind: "idea" as const,
      lat: r.lat!,
      lng: r.lng!,
      startDate: null,
      endDate: null,
      startTime: null,
      allDay: false,
    })),
  ];
}
