"use server";

import { and, asc, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { checkImage, deleteBlobs, uploadReceipt } from "@/data/blob";
import { convertToHome } from "@/data/fx";
import { getHomeCurrency } from "@/data/settings";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { parseCostInput, type CostErrors } from "@/lib/costs";
import { rescaleShares } from "@/lib/money/splits";

export type CostState = {
  errors?: CostErrors & { receipt?: string; form?: string };
};

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

/** Values keyed by traveler id, from fields named `${prefix}:${id}`. */
function byTraveler(form: FormData, prefix: string) {
  const out: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (key.startsWith(`${prefix}:`)) out[key.slice(prefix.length + 1)] = String(value);
  }
  return out;
}

/**
 * Add or edit a cost (F19, F21). The amount is converted to home currency on
 * the server at the cost date's rate; each person's part is kept in both
 * currencies, and the parts always add up exactly.
 */
export async function saveCost(
  tripId: string,
  costId: string | null,
  _prev: CostState,
  form: FormData,
): Promise<CostState> {
  await assertOwner();
  const gone = { errors: { form: "That trip no longer exists." } };
  if (!isTripId(tripId)) return gone;
  if (costId !== null && !isTripId(costId)) return { errors: { form: "That cost is gone." } };

  const travelers = await db()
    .select({ id: schema.traveler.id })
    .from(schema.traveler)
    .where(eq(schema.traveler.tripId, tripId))
    .orderBy(asc(schema.traveler.sortOrder));
  if (!travelers.length) return gone;

  const parsed = parseCostInput(
    {
      description: text(form, "description"),
      date: text(form, "date"),
      category: text(form, "category"),
      currency: text(form, "currency"),
      amount: text(form, "amount"),
      paidBy: text(form, "paidBy"),
      forIds: form.getAll("for").map(String),
      method: text(form, "method"),
      exact: byTraveler(form, "exact"),
      shares: byTraveler(form, "shares"),
      itemId: text(form, "itemId"),
    },
    travelers.map((t) => t.id),
  );
  const receipt = form.get("receipt");
  const receiptFile = receipt instanceof File && receipt.size > 0 ? receipt : null;
  const receiptError = receiptFile ? checkImage(receiptFile) : null;
  if (!parsed.ok || receiptError) {
    return {
      errors: {
        ...(parsed.ok ? {} : parsed.errors),
        ...(receiptError ? { receipt: receiptError } : {}),
      },
    };
  }
  const cost = parsed.value;

  // Only an item on this trip can be linked.
  let itemId: string | null = null;
  if (cost.itemId) {
    const [item] = await db()
      .select({ id: schema.itineraryItem.id })
      .from(schema.itineraryItem)
      .where(and(eq(schema.itineraryItem.id, cost.itemId), eq(schema.itineraryItem.tripId, tripId)))
      .limit(1);
    itemId = item?.id ?? null;
  }

  let current: { receiptBlob: string | null } | undefined;
  if (costId) {
    [current] = await db()
      .select({ receiptBlob: schema.cost.receiptBlob })
      .from(schema.cost)
      .where(and(eq(schema.cost.id, costId), eq(schema.cost.tripId, tripId)))
      .limit(1);
    if (!current) return { errors: { form: "That cost is gone." } };
  }

  const conversion = await convertToHome({
    amountOrig: cost.amount,
    currencyOrig: cost.currency,
    homeCurrency: await getHomeCurrency(),
    date: cost.date,
  });
  if (!conversion) {
    return {
      errors: {
        form: "No exchange rate is available yet. Try again when you’re online, or enter it in your home currency.",
      },
    };
  }
  const home = rescaleShares(conversion.amountHome, cost.shares);

  // A new cost from a receipt scan keeps the scanned photo.
  let draft: { id: string; imageBlob: string } | undefined;
  const draftId = text(form, "draftId");
  if (!costId && isTripId(draftId)) {
    [draft] = await db()
      .select({ id: schema.receiptDraft.id, imageBlob: schema.receiptDraft.imageBlob })
      .from(schema.receiptDraft)
      .where(
        and(
          eq(schema.receiptDraft.id, draftId),
          eq(schema.receiptDraft.tripId, tripId),
          ne(schema.receiptDraft.state, "saved"),
        ),
      )
      .limit(1);
  }
  const removed = text(form, "removeReceipt") === "1";
  let receiptBlob = removed ? null : (current?.receiptBlob ?? draft?.imageBlob ?? null);
  let uploaded: string | null = null;
  const id = costId ?? crypto.randomUUID();
  const row = {
    tripId,
    itemId,
    date: cost.date,
    description: cost.description,
    category: cost.category,
    amountHome: conversion.amountHome,
    homeCurrency: conversion.homeCurrency,
    amountOrig: cost.amount,
    currencyOrig: cost.currency,
    fxRate: conversion.rate,
    paidBy: cost.paidBy,
    splitMethod: cost.method,
  };
  const shareRows = cost.shares.map((s, i) => ({
    costId: id,
    travelerId: s.travelerId,
    amountOrig: s.amount,
    amountHome: home[i].amount,
    shares: s.count ?? null,
  }));

  try {
    if (receiptFile) receiptBlob = uploaded = await uploadReceipt(tripId, receiptFile);
    if (costId) {
      await db().batch([
        db()
          .update(schema.cost)
          .set({ ...row, receiptBlob, updatedAt: new Date() })
          .where(eq(schema.cost.id, costId)),
        db().delete(schema.costShare).where(eq(schema.costShare.costId, costId)),
        db().insert(schema.costShare).values(shareRows),
      ]);
    } else {
      await db().batch([
        db()
          .insert(schema.cost)
          .values({ id, ...row, receiptBlob }),
        db().insert(schema.costShare).values(shareRows),
        ...(draft
          ? [
              db()
                .update(schema.receiptDraft)
                .set({ state: "saved" as const, costId: id, updatedAt: new Date() })
                .where(eq(schema.receiptDraft.id, draft.id)),
            ]
          : []),
      ]);
    }
  } catch (error) {
    console.error("saveCost failed", error);
    await deleteBlobs([uploaded]);
    return { errors: { form: "Couldn’t save the cost. Check your connection and try again." } };
  }
  if (current?.receiptBlob && current.receiptBlob !== receiptBlob) {
    await deleteBlobs([current.receiptBlob]);
  }
  // The scanned photo wasn't kept (removed or replaced).
  if (draft && draft.imageBlob !== receiptBlob) await deleteBlobs([draft.imageBlob]);

  revalidatePath(`/trips/${tripId}`, "layout");
  redirect(
    `/trips/${tripId}/costs?saved=${costId ? "updated" : "added"}&n=${Date.now().toString(36)}`,
  );
}

export type DeleteCostState = { error?: string };

/** Delete a cost, its split and its receipt photo. */
export async function deleteCost(tripId: string, costId: string): Promise<DeleteCostState> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(costId)) return { error: "That cost is gone." };
  const [row] = await db()
    .select({ receiptBlob: schema.cost.receiptBlob })
    .from(schema.cost)
    .where(and(eq(schema.cost.id, costId), eq(schema.cost.tripId, tripId)))
    .limit(1);
  if (!row) return { error: "That cost is gone." };
  try {
    await db().delete(schema.cost).where(eq(schema.cost.id, costId));
  } catch (error) {
    console.error("deleteCost failed", error);
    return { error: "Couldn’t delete it. Check your connection and try again." };
  }
  await deleteBlobs([row.receiptBlob]);
  revalidatePath(`/trips/${tripId}`, "layout");
  redirect(`/trips/${tripId}/costs?saved=deleted&n=${Date.now().toString(36)}`);
}
