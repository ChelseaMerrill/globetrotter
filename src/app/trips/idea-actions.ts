"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { placeDetails, searchPlaces, type DetailsResult, type SearchResult } from "@/data/places";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { ideaStatuses, parseIdeaInput, type IdeaErrors, type IdeaStatus } from "@/lib/ideas";

/** Places search for Add idea, biased to the trip's destinations (F8). */
export async function findPlaces(tripId: string, query: string): Promise<SearchResult> {
  await assertOwner();
  if (!isTripId(tripId)) return { ok: true, hits: [] };
  const [trip] = await db()
    .select({ destinations: schema.trip.destinations })
    .from(schema.trip)
    .where(eq(schema.trip.id, tripId))
    .limit(1);
  if (!trip) return { ok: true, hits: [] };
  return searchPlaces(
    String(query),
    trip.destinations.map((d) => d.name),
  );
}

/** Details for the picked place (cached in `place`), with a suggested category. */
export async function pickPlace(googlePlaceId: string): Promise<DetailsResult> {
  await assertOwner();
  return placeDetails(String(googlePlaceId));
}

export type IdeaState = { errors?: IdeaErrors & { form?: string } };

/** Save a new idea with status "Idea". */
export async function saveIdea(
  tripId: string,
  _prev: IdeaState,
  form: FormData,
): Promise<IdeaState> {
  await assertOwner();
  if (!isTripId(tripId)) return { errors: { form: "That trip no longer exists." } };
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = parseIdeaInput({
    name: text("name"),
    category: text("category"),
    notes: text("notes"),
    placeId: text("placeId"),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  const idea = parsed.value;

  try {
    // Only a place the app has cached can be linked.
    let placeId: string | null = null;
    if (idea.placeId) {
      const [p] = await db()
        .select({ id: schema.place.id })
        .from(schema.place)
        .where(eq(schema.place.id, idea.placeId))
        .limit(1);
      placeId = p?.id ?? null;
    }
    await db()
      .insert(schema.idea)
      .values({ tripId, name: idea.name, category: idea.category, notes: idea.notes, placeId });
  } catch (error) {
    console.error("saveIdea failed", error);
    return { errors: { form: "Couldn’t save the idea. Check your connection and try again." } };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  redirect(`/trips/${tripId}/ideas?saved=added&n=${Date.now().toString(36)}`);
}

const gone = "That idea is gone.";
const isIdea = (tripId: string, ideaId: string) =>
  and(eq(schema.idea.id, ideaId), eq(schema.idea.tripId, tripId));

/** Edit an idea's name, category and notes (its place stays). */
export async function updateIdea(
  tripId: string,
  ideaId: string,
  _prev: IdeaState,
  form: FormData,
): Promise<IdeaState & { done?: number }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(ideaId)) return { errors: { form: gone } };
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = parseIdeaInput({
    name: text("name"),
    category: text("category"),
    notes: text("notes"),
    placeId: "",
  });
  if (!parsed.ok) return { errors: parsed.errors };
  const { name, category, notes } = parsed.value;
  try {
    const updated = await db()
      .update(schema.idea)
      .set({ name, category, notes, updatedAt: new Date() })
      .where(isIdea(tripId, ideaId))
      .returning({ id: schema.idea.id });
    if (!updated.length) return { errors: { form: gone } };
  } catch (error) {
    console.error("updateIdea failed", error);
    return { errors: { form: "Couldn’t save. Check your connection and try again." } };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  return { done: Date.now() };
}

/** Idea · Planned · Booked · Done (F9). */
export async function setIdeaStatus(
  tripId: string,
  ideaId: string,
  status: IdeaStatus,
): Promise<{ error?: string }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(ideaId) || !(status in ideaStatuses)) return { error: gone };
  try {
    const updated = await db()
      .update(schema.idea)
      .set({ status, updatedAt: new Date() })
      .where(isIdea(tripId, ideaId))
      .returning({ id: schema.idea.id });
    if (!updated.length) return { error: gone };
  } catch (error) {
    console.error("setIdeaStatus failed", error);
    return { error: "Couldn’t change the status. Check your connection and try again." };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  return {};
}

/** Delete an idea. A scheduled item stays in the itinerary, unlinked. */
export async function deleteIdea(tripId: string, ideaId: string): Promise<{ error?: string }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(ideaId)) return { error: gone };
  try {
    const deleted = await db()
      .delete(schema.idea)
      .where(isIdea(tripId, ideaId))
      .returning({ id: schema.idea.id });
    if (!deleted.length) return { error: gone };
  } catch (error) {
    console.error("deleteIdea failed", error);
    return { error: "Couldn’t delete it. Check your connection and try again." };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  redirect(`/trips/${tripId}/ideas?saved=deleted&n=${Date.now().toString(36)}`);
}
