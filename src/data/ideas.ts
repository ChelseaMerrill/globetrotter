import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { isTripId } from "./trips";

/** A trip's ideas, newest first, with their cached Google place details. */
export async function listIdeas(tripId: string) {
  await requireOwner();
  if (!isTripId(tripId)) return [];
  return db()
    .select({
      id: schema.idea.id,
      name: schema.idea.name,
      category: schema.idea.category,
      notes: schema.idea.notes,
      status: schema.idea.status,
      address: schema.place.address,
      rating: schema.place.rating,
      photoRef: schema.place.photoRef,
    })
    .from(schema.idea)
    .leftJoin(schema.place, eq(schema.place.id, schema.idea.placeId))
    .where(eq(schema.idea.tripId, tripId))
    .orderBy(desc(schema.idea.createdAt));
}
