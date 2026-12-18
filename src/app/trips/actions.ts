"use server";

import { and, eq, inArray, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { checkImage, deleteBlobs, uploadCover } from "@/data/blob";
import { placeDetails, searchDestinations, type DestinationSearch } from "@/data/places";
import { isTripId, travelerUsage } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import {
  checkTravelerName,
  MAX_TRAVELERS,
  parseTripInput,
  readDestinationField,
  removalBlocker,
  type TripDestination,
  type TripErrors,
} from "@/lib/trips";

export type CreateTripState = {
  errors?: TripErrors & { cover?: string; form?: string };
};

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const texts = (form: FormData, key: string) => form.getAll(key).map(String);

/** The trip fields from the trip form; when editing, travelers are managed separately. */
function parseTripForm(form: FormData, travelers: string[]) {
  return parseTripInput({
    title: text(form, "title"),
    destinations: texts(form, "destination").map(readDestinationField),
    dateMode: text(form, "dateMode") === "undated" ? "undated" : "dates",
    startDate: text(form, "startDate"),
    endDate: text(form, "endDate"),
    year: text(form, "year"),
    travelers,
    timeZone: text(form, "timeZone"),
  });
}

/** Destination search for the trip form: cities, regions and countries (F6). */
export async function findDestinations(
  query: string,
  sessionToken?: string,
): Promise<DestinationSearch> {
  await assertOwner();
  return searchDestinations(String(query), sessionToken ? String(sessionToken) : undefined);
}

export type PickedDestination = { ok: true; destination: TripDestination } | { ok: false };

/** A picked destination's details: where it is, its country and its time zone. */
export async function pickDestination(
  googlePlaceId: string,
  label: string,
  sessionToken?: string,
): Promise<PickedDestination> {
  await assertOwner();
  const r = await placeDetails(
    String(googlePlaceId),
    sessionToken ? String(sessionToken) : undefined,
  );
  if (!r.ok) return { ok: false };
  const { place } = r;
  const parts = (place.address ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    ok: true,
    destination: {
      googlePlaceId: place.googlePlaceId,
      // The suggestion's own words ("Lisbon, Portugal"), as people read it in lists.
      name: String(label).trim().slice(0, 120) || place.name,
      ...(parts.length ? { country: parts[parts.length - 1] } : {}),
      ...(place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng } : {}),
      ...(place.timeZone ? { timeZone: place.timeZone } : {}),
    },
  };
}

function coverFrom(form: FormData) {
  const cover = form.get("cover");
  const file = cover instanceof File && cover.size > 0 ? cover : null;
  return { file, error: file ? checkImage(file) : null };
}

/** New trip (F6): saves the trip, Me + travelers and the cover, then opens it. */
export async function createTrip(_prev: CreateTripState, form: FormData): Promise<CreateTripState> {
  await assertOwner();

  const parsed = parseTripForm(form, texts(form, "traveler"));
  const { file: coverFile, error: coverError } = coverFrom(form);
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

/**
 * Edit trip (F31): name, destinations, dates or year, time zone and cover.
 * A new cover replaces the old one; "removeCover" clears it. Returns to Trip settings.
 */
export async function updateTrip(
  tripId: string,
  _prev: CreateTripState,
  form: FormData,
): Promise<CreateTripState> {
  await assertOwner();
  const gone = { errors: { form: "That trip no longer exists." } };
  if (!isTripId(tripId)) return gone;
  const [current] = await db()
    .select({ coverBlob: schema.trip.coverBlob })
    .from(schema.trip)
    .where(eq(schema.trip.id, tripId))
    .limit(1);
  if (!current) return gone;

  const parsed = parseTripForm(form, []);
  const { file: coverFile, error: coverError } = coverFrom(form);
  if (!parsed.ok || coverError) {
    return {
      errors: { ...(parsed.ok ? {} : parsed.errors), ...(coverError ? { cover: coverError } : {}) },
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- travelers aren't edited here
  const { travelers, ...fields } = parsed.value;
  let coverBlob = text(form, "removeCover") === "1" ? null : current.coverBlob;
  let uploaded: string | null = null;
  try {
    if (coverFile) coverBlob = uploaded = await uploadCover(tripId, coverFile);
    await db()
      .update(schema.trip)
      .set({ ...fields, coverBlob, updatedAt: new Date() })
      .where(eq(schema.trip.id, tripId));
  } catch (error) {
    console.error("updateTrip failed", error);
    await deleteBlobs([uploaded]);
    return { errors: { form: "Couldn’t save the changes. Check your connection and try again." } };
  }
  if (current.coverBlob && current.coverBlob !== coverBlob) await deleteBlobs([current.coverBlob]);

  revalidatePath("/", "layout");
  redirect(`/trips/${tripId}/settings`);
}

/** Result of a traveler change; `done` changes on each success so a dialog can close. */
export type TravelerState = { error?: string; done?: number };

const gonePerson = { error: "That traveler is no longer on this trip." };

const tripTravelers = (tripId: string) =>
  db()
    .select({ id: schema.traveler.id, name: schema.traveler.name, isMe: schema.traveler.isMe })
    .from(schema.traveler)
    .where(eq(schema.traveler.tripId, tripId));

/** Add a traveler (F31), after everyone already on the trip. */
export async function addTraveler(
  tripId: string,
  _prev: TravelerState,
  form: FormData,
): Promise<TravelerState> {
  await assertOwner();
  if (!isTripId(tripId)) return { error: "That trip no longer exists." };
  const people = await tripTravelers(tripId);
  if (people.length === 0) return { error: "That trip no longer exists." };
  const others = people.filter((p) => !p.isMe);
  if (others.length >= MAX_TRAVELERS) {
    return { error: `Up to ${MAX_TRAVELERS} travelers besides you.` };
  }
  const checked = checkTravelerName(
    text(form, "name"),
    others.map((p) => p.name),
  );
  if (!checked.ok) return { error: checked.error };

  const [{ last }] = await db()
    .select({ last: max(schema.traveler.sortOrder) })
    .from(schema.traveler)
    .where(eq(schema.traveler.tripId, tripId));
  await db()
    .insert(schema.traveler)
    .values({ tripId, name: checked.name, colorIndex: others.length, sortOrder: (last ?? 0) + 1 });
  revalidatePath("/", "layout");
  return { done: Date.now() };
}

/** Rename a traveler (F31). "Me" keeps its name. */
export async function renameTraveler(
  tripId: string,
  travelerId: string,
  _prev: TravelerState,
  form: FormData,
): Promise<TravelerState> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(travelerId)) return gonePerson;
  const people = await tripTravelers(tripId);
  const person = people.find((p) => p.id === travelerId);
  if (!person || person.isMe) return gonePerson;
  const checked = checkTravelerName(
    text(form, "name"),
    people.filter((p) => !p.isMe && p.id !== travelerId).map((p) => p.name),
  );
  if (!checked.ok) return { error: checked.error };

  await db()
    .update(schema.traveler)
    .set({ name: checked.name, updatedAt: new Date() })
    .where(and(eq(schema.traveler.id, travelerId), eq(schema.traveler.tripId, tripId)));
  revalidatePath("/", "layout");
  return { done: Date.now() };
}

/** Remove a traveler (F31), but not while they're on costs or payments: balances stay exact. */
export async function removeTraveler(tripId: string, travelerId: string): Promise<TravelerState> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(travelerId)) return gonePerson;
  const person = (await tripTravelers(tripId)).find((p) => p.id === travelerId);
  if (!person || person.isMe) return gonePerson;
  const blocker = removalBlocker(person.name, (await travelerUsage(tripId)).get(travelerId));
  if (blocker) return { error: blocker };

  try {
    await db()
      .delete(schema.traveler)
      .where(and(eq(schema.traveler.id, travelerId), eq(schema.traveler.tripId, tripId)));
  } catch (error) {
    // A cost saved a moment ago still protects them: the database refuses the delete.
    console.error("removeTraveler failed", error);
    return { error: `${person.name} was just added to a cost, so they stay on the trip.` };
  }
  revalidatePath("/", "layout");
  return { done: Date.now() };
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
