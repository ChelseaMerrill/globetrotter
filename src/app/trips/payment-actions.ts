"use server";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { getHomeCurrency } from "@/data/settings";
import { isTripId } from "@/data/trips";
import { assertOwner } from "@/lib/auth-guard";
import { parsePaymentInput, type PaymentErrors } from "@/lib/payments";

export type PaymentState = { errors?: PaymentErrors & { form?: string }; done?: number };

/**
 * Record or edit a payment between travelers (F23). Payments are in home
 * currency, so the original amount is the home amount at a rate of 1.
 */
export async function savePayment(
  tripId: string,
  paymentId: string | null,
  _prev: PaymentState,
  form: FormData,
): Promise<PaymentState> {
  await assertOwner();
  if (!isTripId(tripId)) return { errors: { form: "That trip no longer exists." } };
  if (paymentId !== null && !isTripId(paymentId)) {
    return { errors: { form: "That payment is gone." } };
  }
  const [travelers, currency] = await Promise.all([
    db()
      .select({ id: schema.traveler.id })
      .from(schema.traveler)
      .where(eq(schema.traveler.tripId, tripId))
      .orderBy(asc(schema.traveler.sortOrder)),
    getHomeCurrency(),
  ]);
  const parsed = parsePaymentInput(
    {
      from: String(form.get("from") ?? ""),
      to: String(form.get("to") ?? ""),
      amount: String(form.get("amount") ?? ""),
      date: String(form.get("date") ?? ""),
    },
    travelers.map((t) => t.id),
    currency,
  );
  if (!parsed.ok) return { errors: parsed.errors };
  const p = parsed.value;
  const row = {
    fromTraveler: p.from,
    toTraveler: p.to,
    date: p.date,
    amountHome: p.amount,
    homeCurrency: currency,
    amountOrig: p.amount,
    currencyOrig: currency,
    fxRate: "1",
  };

  try {
    if (paymentId) {
      const updated = await db()
        .update(schema.payment)
        .set({ ...row, updatedAt: new Date() })
        .where(and(eq(schema.payment.id, paymentId), eq(schema.payment.tripId, tripId)))
        .returning({ id: schema.payment.id });
      if (!updated.length) return { errors: { form: "That payment is gone." } };
    } else {
      await db()
        .insert(schema.payment)
        .values({ tripId, ...row });
    }
  } catch (error) {
    console.error("savePayment failed", error);
    return { errors: { form: "Couldn’t save the payment. Check your connection and try again." } };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  return { done: Date.now() };
}

export async function deletePayment(
  tripId: string,
  paymentId: string,
): Promise<{ error?: string }> {
  await assertOwner();
  if (!isTripId(tripId) || !isTripId(paymentId)) return { error: "That payment is gone." };
  try {
    await db()
      .delete(schema.payment)
      .where(and(eq(schema.payment.id, paymentId), eq(schema.payment.tripId, tripId)));
  } catch (error) {
    console.error("deletePayment failed", error);
    return { error: "Couldn’t delete it. Check your connection and try again." };
  }
  revalidatePath(`/trips/${tripId}`, "layout");
  return {};
}
