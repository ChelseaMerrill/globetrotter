import "server-only";
import { and, asc, desc, eq, min } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { failIfAsked } from "./faults";
import { isTripId } from "./trips";

const columns = {
  id: schema.idea.id,
  name: schema.idea.name,
  category: schema.idea.category,
  notes: schema.idea.notes,
  status: schema.idea.status,
  googlePlaceId: schema.place.googlePlaceId,
  address: schema.place.address,
  rating: schema.place.rating,
  priceLevel: schema.place.priceLevel,
  photoRef: schema.place.photoRef,
  hours: schema.place.hours,
  website: schema.place.website,
  timeZone: schema.place.timeZone,
};

/** When a scheduled idea first appears in the itinerary (for "Planned · Jun 14"). */
const scheduled = () =>
  db()
    .select({
      ideaId: schema.itineraryItem.ideaId,
      date: min(schema.itineraryItem.startDate).as("date"),
    })
    .from(schema.itineraryItem)
    .groupBy(schema.itineraryItem.ideaId)
    .as("scheduled");

/** A trip's ideas, newest first, with their cached Google place details (F9). */
export async function listIdeas(tripId: string) {
  await requireOwner();
  await failIfAsked("ideas");
  if (!isTripId(tripId)) return [];
  const s = scheduled();
  return db()
    .select({ ...columns, scheduledOn: s.date })
    .from(schema.idea)
    .leftJoin(schema.place, eq(schema.place.id, schema.idea.placeId))
    .leftJoin(s, eq(s.ideaId, schema.idea.id))
    .where(eq(schema.idea.tripId, tripId))
    .orderBy(desc(schema.idea.createdAt));
}

export type IdeaRow = Awaited<ReturnType<typeof listIdeas>>[number];

/** One idea, for its detail page (F16). */
export async function getIdea(tripId: string, ideaId: string): Promise<IdeaRow | null> {
  await requireOwner();
  await failIfAsked("ideas");
  if (!isTripId(tripId) || !isTripId(ideaId)) return null;
  const s = scheduled();
  const [row] = await db()
    .select({ ...columns, scheduledOn: s.date })
    .from(schema.idea)
    .leftJoin(schema.place, eq(schema.place.id, schema.idea.placeId))
    .leftJoin(s, eq(s.ideaId, schema.idea.id))
    .where(and(eq(schema.idea.id, ideaId), eq(schema.idea.tripId, tripId)))
    .limit(1);
  return row ?? null;
}

/** Where an idea sits in the itinerary, so its page can link back (F10). */
export async function ideaSchedule(tripId: string, ideaId: string) {
  await requireOwner();
  if (!isTripId(tripId) || !isTripId(ideaId)) return [];
  const i = schema.itineraryItem;
  const rows = await db()
    .select({
      id: i.id,
      startDate: i.startDate,
      startTime: i.startTime,
      endTime: i.endTime,
      allDay: i.allDay,
    })
    .from(i)
    .where(and(eq(i.ideaId, ideaId), eq(i.tripId, tripId)))
    .orderBy(asc(i.startDate), asc(i.startTime));
  return rows.map((r) => ({
    ...r,
    startTime: r.startTime?.slice(0, 5) ?? null,
    endTime: r.endTime?.slice(0, 5) ?? null,
  }));
}

export type IdeaScheduleRow = Awaited<ReturnType<typeof ideaSchedule>>[number];
