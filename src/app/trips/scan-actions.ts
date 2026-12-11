"use server";

import { get } from "@vercel/blob";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { checkImage, deleteBlobs, uploadScan } from "@/data/blob";
import { readReceiptImage } from "@/data/receipt-reader";
import { getHomeCurrency } from "@/data/settings";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { isCurrencyCode } from "@/lib/currencies";
import { isUnreadable, toDraft, type ReceiptDraft } from "@/lib/receipt";
import { isIsoDate } from "@/lib/trips";

export type StartScanResult = { draftId?: string; error?: string };

/** Step 1 (F24): store the photo and open a draft, so the flow survives a reload. */
export async function startScan(tripId: string, form: FormData): Promise<StartScanResult> {
  await assertOwner();
  if (!isTripId(tripId)) return { error: "That trip no longer exists." };
  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return { error: "Take or choose a photo." };
  const problem = checkImage(photo);
  if (problem) return { error: problem };

  let pathname: string | null = null;
  try {
    pathname = await uploadScan(tripId, photo);
    const [draft] = await db()
      .insert(schema.receiptDraft)
      .values({ tripId, imageBlob: pathname, state: "reading" })
      .returning({ id: schema.receiptDraft.id });
    return { draftId: draft.id };
  } catch (error) {
    console.error("startScan failed", error);
    await deleteBlobs([pathname]);
    return { error: "Couldn’t upload the photo. Check your connection and try again." };
  }
}

export type ReadState =
  | { state: "review"; draft: ReceiptDraft }
  | { state: "failed"; reason: "unreadable" | "unavailable" | "not-set-up" }
  | { state: "gone" };

const MEDIA = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/**
 * Step 1, reading: sends the photo to Claude once and keeps the result on the
 * draft. Calling it again (after a reload) returns what's already there.
 */
export async function readScan(tripId: string, draftId: string): Promise<ReadState> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(draftId)) return { state: "gone" };
  const draft = await loadDraft(tripId, draftId);
  if (!draft) return { state: "gone" };
  if (draft.state !== "reading" && draft.state !== "failed") {
    return draft.extracted
      ? { state: "review", draft: draft.extracted as ReceiptDraft }
      : { state: "failed", reason: "unreadable" };
  }

  const ext = draft.imageBlob.split(".").pop() as keyof typeof MEDIA;
  const blob = await get(draft.imageBlob, { access: "private" }).catch(() => null);
  if (!blob || blob.statusCode !== 200) return { state: "failed", reason: "unavailable" };
  const data = Buffer.from(await new Response(blob.stream).arrayBuffer());

  const result = await readReceiptImage(
    { data, mediaType: MEDIA[ext] ?? "image/jpeg" },
    draft.imageBlob,
  );
  if (!result.ok) {
    if (result.reason === "unreadable") {
      await db()
        .update(schema.receiptDraft)
        .set({ state: "failed", updatedAt: new Date() })
        .where(eq(schema.receiptDraft.id, draftId));
    }
    return { state: "failed", reason: result.reason };
  }

  const extracted = toDraft(result.reading, await defaultCurrency(tripId));
  if (isUnreadable(result.reading, extracted)) {
    await db()
      .update(schema.receiptDraft)
      .set({ state: "failed", updatedAt: new Date() })
      .where(eq(schema.receiptDraft.id, draftId));
    return { state: "failed", reason: "unreadable" };
  }
  await db()
    .update(schema.receiptDraft)
    .set({ state: "review", extracted, updatedAt: new Date() })
    .where(eq(schema.receiptDraft.id, draftId));
  return { state: "review", draft: extracted };
}

/** Keeps the owner's edits on the review screen (step 2). */
export async function saveScanReview(
  tripId: string,
  draftId: string,
  value: ReceiptDraft,
): Promise<{ error?: string }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(draftId)) return { error: "That scan is gone." };
  const clean = cleanDraft(value);
  if (!clean) return { error: "Check the amounts." };
  const updated = await db()
    .update(schema.receiptDraft)
    .set({ extracted: clean, state: "review", updatedAt: new Date() })
    .where(and(eq(schema.receiptDraft.id, draftId), eq(schema.receiptDraft.tripId, tripId)))
    .returning({ id: schema.receiptDraft.id });
  return updated.length ? {} : { error: "That scan is gone." };
}

/** Cancel or retake: forget the draft and its photo. */
export async function discardScan(tripId: string, draftId: string): Promise<void> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(draftId)) return;
  const [gone] = await db()
    .delete(schema.receiptDraft)
    .where(and(eq(schema.receiptDraft.id, draftId), eq(schema.receiptDraft.tripId, tripId)))
    .returning({ imageBlob: schema.receiptDraft.imageBlob, costId: schema.receiptDraft.costId });
  // A saved scan's photo now belongs to its cost.
  if (gone && !gone.costId) await deleteBlobs([gone.imageBlob]);
}

async function loadDraft(tripId: string, draftId: string) {
  const [draft] = await db()
    .select()
    .from(schema.receiptDraft)
    .where(and(eq(schema.receiptDraft.id, draftId), eq(schema.receiptDraft.tripId, tripId)))
    .limit(1);
  return draft;
}

/** The trip's latest cost currency (likely the local one), else home currency. */
async function defaultCurrency(tripId: string) {
  const [last] = await db()
    .select({ currency: schema.cost.currencyOrig })
    .from(schema.cost)
    .where(eq(schema.cost.tripId, tripId))
    .orderBy(desc(schema.cost.createdAt))
    .limit(1);
  return last?.currency ?? (await getHomeCurrency());
}

const minor = (v: unknown) =>
  v === null ? null : Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : undefined;

/** Validates a draft coming back from the browser. */
function cleanDraft(v: ReceiptDraft): ReceiptDraft | null {
  if (!v || typeof v !== "object" || !Array.isArray(v.lines) || v.lines.length > 200) return null;
  if (!isCurrencyCode(v.currency)) return null;
  const lines = v.lines.map((l) => ({
    name: String(l?.name ?? "").slice(0, 120),
    quantity: Number.isInteger(l?.quantity) && l.quantity > 0 && l.quantity < 1000 ? l.quantity : 1,
    amount: minor(l?.amount),
  }));
  const totals = [v.subtotal, v.tax, v.tip, v.total].map(minor);
  if (lines.some((l) => l.amount === undefined) || totals.some((t) => t === undefined)) {
    return null;
  }
  return {
    merchant: String(v.merchant ?? "").slice(0, 120),
    date: v.date && isIsoDate(v.date) ? v.date : null,
    currency: v.currency,
    lines: lines as ReceiptDraft["lines"],
    subtotal: totals[0]!,
    tax: totals[1]!,
    tip: totals[2]!,
    total: totals[3]!,
  };
}
