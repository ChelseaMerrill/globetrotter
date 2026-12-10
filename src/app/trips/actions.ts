"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { checkImage, deleteBlobs, uploadCover } from "@/data/blob";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { parseTripInput, type TripErrors } from "@/lib/trips";

export type CreateTripState = {
  errors?: TripErrors & { cover?: string; form?: string };
};

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const texts = (form: FormData, key: string) => form.getAll(key).map(String);

/** New trip (F6): saves the trip, Me + travelers and the cover, then opens it. */
export async function createTrip(_prev: CreateTripState, form: FormData): Promise<CreateTripState> {
  await assertOwner();

  const parsed = parseTripInput({
    title: text(form, "title"),
    destinations: texts(form, "destination"),
    dateMode: text(form, "dateMode") === "undated" ? "undated" : "dates",
    startDate: text(form, "startDate"),
    endDate: text(form, "endDate"),
    year: text(form, "year"),
    travelers: texts(form, "traveler"),
    timeZone: text(form, "timeZone"),
  });
  const cover = form.get("cover");
  const coverFile = cover instanceof File && cover.size > 0 ? cover : null;
  const coverError = coverFile ? checkImage(coverFile) : null;
  if (!parsed.ok || coverError) {
    return {
      errors: { ...(parsed.ok ? {} : parsed.errors), ...(coverError ? { cover: coverError } : {}) },
    };
  }

  const trip = parsed.value;
  const id = crypto.randomUUID();
  let coverBlob: string | null = null;
  try {
    if (coverFile) coverBlob = await uploadCover(id, coverFile);
    await db().batch([
      db()
        .insert(schema.trip)
        .values({ id, ...trip, coverBlob }),
      db()
        .insert(schema.traveler)
        .values([
          { tripId: id, name: "Me", isMe: true, colorIndex: 0, sortOrder: 0 },
          ...trip.travelers.map((name, i) => ({
            tripId: id,
            name,
            colorIndex: i,
            sortOrder: i + 1,
          })),
        ]),
    ]);
  } catch (error) {
    console.error("createTrip failed", error);
    await deleteBlobs([coverBlob]);
    return { errors: { form: "Couldn’t save the trip. Check your connection and try again." } };
  }

  revalidatePath("/", "layout");
  redirect(`/trips/${id}`);
}

export type DeleteTripState = { error?: string };

/**
 * Deletes a trip after the owner typed its name. Database rows cascade;
 * stored files (cover, attachments, receipts) are removed afterwards.
 */
export async function deleteTrip(
  tripId: string,
  _prev: DeleteTripState,
  form: FormData,
): Promise<DeleteTripState> {
  await assertOwner();
  if (!isTripId(tripId)) return { error: "That trip no longer exists." };

  const [trip] = await db()
    .select({ title: schema.trip.title, year: schema.trip.year, coverBlob: schema.trip.coverBlob })
    .from(schema.trip)
    .where(eq(schema.trip.id, tripId))
    .limit(1);
  if (!trip) return { error: "That trip no longer exists." };
  if (text(form, "confirm").trim() !== trip.title) {
    return { error: "Type the trip name exactly to confirm." };
  }

  const itemIds = (
    await db()
      .select({ id: schema.itineraryItem.id })
      .from(schema.itineraryItem)
      .where(eq(schema.itineraryItem.tripId, tripId))
  ).map((r) => r.id);
  const [attachments, receipts, drafts] = await Promise.all([
    itemIds.length
      ? db()
          .select({ p: schema.attachment.blobPathname })
          .from(schema.attachment)
          .where(inArray(schema.attachment.itemId, itemIds))
      : Promise.resolve([]),
    db()
      .select({ p: schema.cost.receiptBlob })
      .from(schema.cost)
      .where(eq(schema.cost.tripId, tripId)),
    db()
      .select({ p: schema.receiptDraft.imageBlob })
      .from(schema.receiptDraft)
      .where(eq(schema.receiptDraft.tripId, tripId)),
  ]);

  await db().delete(schema.trip).where(eq(schema.trip.id, tripId));
  await deleteBlobs([trip.coverBlob, ...[...attachments, ...receipts, ...drafts].map((r) => r.p)]);

  revalidatePath("/", "layout");
  redirect(`/year/${trip.year}`);
}
