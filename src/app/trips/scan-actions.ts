"use server";

import { get } from "@vercel/blob";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { checkImage, deleteBlobs, uploadScan } from "@/data/blob";
import { convertToHome } from "@/data/fx";
import { readReceiptImage } from "@/data/receipt-reader";
import { getHomeCurrency } from "@/data/settings";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { parseCostInput, type CostErrors } from "@/lib/costs";
import { isCurrencyCode } from "@/lib/currencies";
import { minorDigits } from "@/lib/money/convert";
import { rescaleShares } from "@/lib/money/splits";
import { isUnreadable, splitReceipt, toDraft, type ReceiptDraft } from "@/lib/receipt";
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

export type ScanStep = "review" | "assign" | "summary";

/** Keeps the owner's edits and the step they're on (review, assign, summary). */
export async function saveScanReview(
  tripId: string,
  draftId: string,
  value: ReceiptDraft,
  step: ScanStep = "review",
): Promise<{ error?: string }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(draftId)) return { error: "That scan is gone." };
  if (!["review", "assign", "summary"].includes(step)) return { error: "That scan is gone." };
  const clean = cleanDraft(value);
  if (!clean) return { error: "Check the amounts." };
  const updated = await db()
    .update(schema.receiptDraft)
    .set({ extracted: clean, state: step, updatedAt: new Date() })
    .where(
      and(
        eq(schema.receiptDraft.id, draftId),
        eq(schema.receiptDraft.tripId, tripId),
        ne(schema.receiptDraft.state, "saved"),
      ),
    )
    .returning({ id: schema.receiptDraft.id });
  return updated.length ? {} : { error: "That scan is gone." };
}

export type ScanCostInput = {
  draft: ReceiptDraft;
  paidBy: string;
  category: string;
  description: string;
  date: string;
};

/**
 * Step 4 (F25): one cost with each person's exact part (their items plus a
 * proportional share of tax and tip), the receipt photo kept on it.
 */
export async function saveScanCost(
  tripId: string,
  draftId: string,
  input: ScanCostInput,
): Promise<{ error?: string; errors?: CostErrors }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(draftId)) return { error: "That scan is gone." };
  const draft = await loadDraft(tripId, draftId);
  if (!draft || draft.state === "saved") return { error: "That scan is gone." };
  const clean = cleanDraft(input.draft);
  if (!clean || clean.total === null || clean.lines.some((l) => l.amount === null || !l.name)) {
    return { error: "Check the items and total." };
  }

  const travelers = await db()
    .select({ id: schema.traveler.id })
    .from(schema.traveler)
    .where(eq(schema.traveler.tripId, tripId))
    .orderBy(asc(schema.traveler.sortOrder));
  const order = travelers.map((t) => t.id);
  const r = splitReceipt(clean, order);
  if (r.unassigned.length || !r.split.length) return { error: "Assign every item first." };
  if (r.split.some((p) => p.total < 0)) return { error: "Check the items and total." };

  // The same checks as Add cost, with each person's part as an exact split.
  const d = minorDigits(clean.currency);
  const text = (m: number) => (m / 10 ** d).toFixed(d);
  const parsed = parseCostInput(
    {
      description: input.description,
      date: input.date,
      category: input.category,
      currency: clean.currency,
      amount: text(r.total),
      paidBy: input.paidBy,
      forIds: r.split.map((p) => p.travelerId),
      method: "exact",
      exact: Object.fromEntries(r.split.map((p) => [p.travelerId, text(p.total)])),
      shares: {},
      itemId: "",
    },
    order,
  );
  if (!parsed.ok) return { errors: parsed.errors };
  const cost = parsed.value;

  const conversion = await convertToHome({
    amountOrig: cost.amount,
    currencyOrig: cost.currency,
    homeCurrency: await getHomeCurrency(),
    date: cost.date,
  });
  if (!conversion) {
    return { error: "No exchange rate is available yet. Try again when you’re online." };
  }
  const home = rescaleShares(conversion.amountHome, cost.shares);
  const id = crypto.randomUUID();
  try {
    await db().batch([
      db().insert(schema.cost).values({
        id,
        tripId,
        date: cost.date,
        description: cost.description,
        category: cost.category,
        amountHome: conversion.amountHome,
        homeCurrency: conversion.homeCurrency,
        amountOrig: cost.amount,
        currencyOrig: cost.currency,
        fxRate: conversion.rate,
        paidBy: cost.paidBy,
        splitMethod: "itemized",
        receiptBlob: draft.imageBlob,
      }),
      db()
        .insert(schema.costShare)
        .values(
          cost.shares.map((s, i) => ({
            costId: id,
            travelerId: s.travelerId,
            amountOrig: s.amount,
            amountHome: home[i].amount,
          })),
        ),
      db()
        .update(schema.receiptDraft)
        .set({ extracted: clean, state: "saved", costId: id, updatedAt: new Date() })
        .where(eq(schema.receiptDraft.id, draftId)),
    ]);
  } catch (error) {
    console.error("saveScanCost failed", error);
    return { error: "Couldn’t save the cost. Check your connection and try again." };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  redirect(`/trips/${tripId}/costs?saved=added&n=${Date.now().toString(36)}`);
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
    ...(Array.isArray(l?.travelerIds)
      ? { travelerIds: [...new Set(l.travelerIds.filter((id) => isTripId(id)))].slice(0, 50) }
      : {}),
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
