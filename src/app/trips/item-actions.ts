"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { MAX_CONFIRMATION, parseItemInput, parseLinks, type ItemErrors } from "@/lib/items";

/** Result of saving an item; `done` changes on each success so the sheet can close. */
export type ItemState = {
  errors?: ItemErrors & { form?: string; links?: string; confirmationNo?: string };
  done?: number;
};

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
  const links = parseLinks(
    form.getAll("linkLabel").map(String),
    form.getAll("linkUrl").map(String),
  );
  const confirmationNo = text(form, "confirmationNo").trim();
  const extra = {
    ...(links.ok ? {} : { links: links.error }),
    ...(confirmationNo.length > MAX_CONFIRMATION
      ? { confirmationNo: `Keep it under ${MAX_CONFIRMATION} characters.` }
      : {}),
  };
  if (!parsed.ok || !links.ok || Object.keys(extra).length) {
    return { errors: { ...(parsed.ok ? {} : parsed.errors), ...extra } };
  }

  const { ideaId, ...rest } = parsed.value;
  const fields = { ...rest, confirmationNo: confirmationNo || null };
  const linkRows = (id: string) =>
    links.value.map((l, i) => ({ itemId: id, label: l.label, url: l.url, sortOrder: i }));
  try {
    const [trip] = await db()
      .select({ id: schema.trip.id })
      .from(schema.trip)
      .where(eq(schema.trip.id, tripId))
      .limit(1);
    if (!trip) return gone;

    // Only an idea from this trip can be linked.
    let idea: { id: string; status: string; placeId: string | null } | undefined;
    if (ideaId) {
      [idea] = await db()
        .select({ id: schema.idea.id, status: schema.idea.status, placeId: schema.idea.placeId })
        .from(schema.idea)
        .where(and(eq(schema.idea.id, ideaId), eq(schema.idea.tripId, tripId)))
        .limit(1);
    }

    if (itemId === null) {
      const id = crypto.randomUUID();
      await db().batch([
        db()
          .insert(schema.itineraryItem)
          // The idea's place comes along, for directions and the map pin.
          .values({
            id,
            tripId,
            ...fields,
            ideaId: idea?.id ?? null,
            placeId: idea?.placeId ?? null,
          }),
        ...(links.value.length ? [db().insert(schema.itemLink).values(linkRows(id))] : []),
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
      const [exists] = await db()
        .select({ id: schema.itineraryItem.id })
        .from(schema.itineraryItem)
        .where(and(eq(schema.itineraryItem.id, itemId), eq(schema.itineraryItem.tripId, tripId)))
        .limit(1);
      if (!exists) return { errors: { form: "That item is gone." } };
      // Links are replaced as a set, in one transaction with the item.
      await db().batch([
        db()
          .update(schema.itineraryItem)
          .set({ ...fields, updatedAt: new Date() })
          .where(eq(schema.itineraryItem.id, itemId)),
        db().delete(schema.itemLink).where(eq(schema.itemLink.itemId, itemId)),
        ...(links.value.length ? [db().insert(schema.itemLink).values(linkRows(itemId))] : []),
      ]);
    }
  } catch (error) {
    console.error("saveItem failed", error);
    return { errors: { form: "Couldn’t save it. Check your connection and try again." } };
  }

  revalidatePath(`/trips/${tripId}`, "layout");
  return { done: Date.now() };
}
