"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { parseItemInput, type ItemErrors } from "@/lib/items";

/** Result of saving an item; `done` changes on each success so the sheet can close. */
export type ItemState = { errors?: ItemErrors & { form?: string }; done?: number };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

/**
 * Add or edit an itinerary item (F11). `itemId` null adds. Scheduling an idea
 * links it and moves the idea from "idea" to "planned".
 */
export async function saveItem(
  tripId: string,
  itemId: string | null,
  _prev: ItemState,
  form: FormData,
): Promise<ItemState> {
  await assertOwner();
  const gone = { errors: { form: "That trip no longer exists." } };
  if (!isTripId(tripId)) return gone;
  if (itemId !== null && !isTripId(itemId)) return { errors: { form: "That item is gone." } };

  const parsed = parseItemInput({
    title: text(form, "title"),
    category: text(form, "category"),
    startDate: text(form, "startDate"),
    endDate: text(form, "endDate"),
    allDay: text(form, "allDay") === "1",
    startTime: text(form, "startTime"),
    endTime: text(form, "endTime"),
    timeZone: text(form, "timeZone"),
    endTimeZone: text(form, "endTimeZone"),
    notes: text(form, "notes"),
    ideaId: text(form, "ideaId"),
  });
  if (!parsed.ok) return { errors: parsed.errors };

  const { ideaId, ...fields } = parsed.value;
  try {
    const [trip] = await db()
      .select({ id: schema.trip.id })
      .from(schema.trip)
      .where(eq(schema.trip.id, tripId))
      .limit(1);
    if (!trip) return gone;

    // Only an idea from this trip can be linked.
    let idea: { id: string; status: string } | undefined;
    if (ideaId) {
      [idea] = await db()
        .select({ id: schema.idea.id, status: schema.idea.status })
        .from(schema.idea)
        .where(and(eq(schema.idea.id, ideaId), eq(schema.idea.tripId, tripId)))
        .limit(1);
    }

    if (itemId === null) {
      await db().batch([
        db()
          .insert(schema.itineraryItem)
          .values({ tripId, ...fields, ideaId: idea?.id ?? null }),
        ...(idea?.status === "idea"
          ? [
              db()
                .update(schema.idea)
                .set({ status: "planned" as const })
                .where(eq(schema.idea.id, idea.id)),
            ]
          : []),
      ]);
    } else {
      const updated = await db()
        .update(schema.itineraryItem)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(eq(schema.itineraryItem.id, itemId), eq(schema.itineraryItem.tripId, tripId)))
        .returning({ id: schema.itineraryItem.id });
      if (!updated.length) return { errors: { form: "That item is gone." } };
    }
  } catch (error) {
    console.error("saveItem failed", error);
    return { errors: { form: "Couldn’t save it. Check your connection and try again." } };
  }

  revalidatePath(`/trips/${tripId}`, "layout");
  return { done: Date.now() };
}
