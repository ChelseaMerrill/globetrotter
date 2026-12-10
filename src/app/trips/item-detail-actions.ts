"use server";

import { and, eq, ne } from "drizzle-orm";
import { put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { deleteBlobs } from "@/data/blob";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { checkAttachment, safeFileName } from "@/lib/items";

export type DetailState = { error?: string; done?: number };

async function itemOf(tripId: string, itemId: string) {
  if (!isTripId(tripId) || !isTripId(itemId)) return null;
  const [item] = await db()
    .select({ id: schema.itineraryItem.id, ideaId: schema.itineraryItem.ideaId })
    .from(schema.itineraryItem)
    .where(and(eq(schema.itineraryItem.id, itemId), eq(schema.itineraryItem.tripId, tripId)))
    .limit(1);
  return item ?? null;
}

const refresh = (tripId: string) => revalidatePath(`/trips/${tripId}`, "layout");

/** Attach a ticket or boarding pass (F14), stored privately in Blob. */
export async function addAttachment(
  tripId: string,
  itemId: string,
  _prev: DetailState,
  form: FormData,
): Promise<DetailState> {
  await assertOwner();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to attach." };
  const problem = checkAttachment(file);
  if (problem) return { error: problem };

  let pathname: string | null = null;
  try {
    if (!(await itemOf(tripId, itemId))) return { error: "That item is gone." };
    const fileName = safeFileName(file.name);
    const blob = await put(`trips/${tripId}/items/${itemId}/${fileName}`, file, {
      access: "private",
      contentType: file.type,
      addRandomSuffix: true,
    });
    pathname = blob.pathname;
    await db().insert(schema.attachment).values({
      itemId,
      blobPathname: pathname,
      fileName,
      mimeType: file.type,
      size: file.size,
    });
  } catch (error) {
    console.error("addAttachment failed", error);
    await deleteBlobs([pathname]);
    return { error: "Couldn’t attach that file. Check your connection and try again." };
  }
  refresh(tripId);
  return { done: Date.now() };
}

export async function removeAttachment(tripId: string, attachmentId: string): Promise<DetailState> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(attachmentId)) return { error: "That file is gone." };
  const [row] = await db()
    .select({ pathname: schema.attachment.blobPathname })
    .from(schema.attachment)
    .innerJoin(schema.itineraryItem, eq(schema.itineraryItem.id, schema.attachment.itemId))
    .where(and(eq(schema.attachment.id, attachmentId), eq(schema.itineraryItem.tripId, tripId)))
    .limit(1);
  if (!row) return { error: "That file is gone." };
  try {
    await db().delete(schema.attachment).where(eq(schema.attachment.id, attachmentId));
  } catch (error) {
    console.error("removeAttachment failed", error);
    return { error: "Couldn’t remove it. Check your connection and try again." };
  }
  await deleteBlobs([row.pathname]);
  refresh(tripId);
  return { done: Date.now() };
}

/**
 * Delete an item with its links and attachments. Linked costs stay (unlinked).
 * An idea it came from goes back to "idea" if nothing else schedules it.
 */
export async function deleteItem(tripId: string, itemId: string): Promise<DetailState> {
  await assertOwner();
  const item = await itemOf(tripId, itemId);
  if (!item) return { error: "That item is gone." };
  const files = await db()
    .select({ p: schema.attachment.blobPathname })
    .from(schema.attachment)
    .where(eq(schema.attachment.itemId, itemId));
  try {
    await db().delete(schema.itineraryItem).where(eq(schema.itineraryItem.id, itemId));
    if (item.ideaId) {
      const others = await db()
        .select({ id: schema.itineraryItem.id })
        .from(schema.itineraryItem)
        .where(
          and(eq(schema.itineraryItem.ideaId, item.ideaId), ne(schema.itineraryItem.id, itemId)),
        )
        .limit(1);
      if (!others.length) {
        await db()
          .update(schema.idea)
          .set({ status: "idea" })
          .where(and(eq(schema.idea.id, item.ideaId), eq(schema.idea.status, "planned")));
      }
    }
  } catch (error) {
    console.error("deleteItem failed", error);
    return { error: "Couldn’t delete it. Check your connection and try again." };
  }
  await deleteBlobs(files.map((f) => f.p));
  refresh(tripId);
  return { done: Date.now() };
}
