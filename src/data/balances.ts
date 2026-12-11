import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import type { TableCost } from "@/lib/cost-table";
import { isSettled, netBalances, simplifyDebts } from "@/lib/money/balances";

export type PaymentRow = { id: string; from: string; to: string; amount: number; date: string };

/** Recorded payments, newest first. */
export async function listPayments(tripId: string): Promise<PaymentRow[]> {
  await requireOwner();
  return db()
    .select({
      id: schema.payment.id,
      from: schema.payment.fromTraveler,
      to: schema.payment.toTraveler,
      amount: schema.payment.amountHome,
      date: schema.payment.date,
    })
    .from(schema.payment)
    .where(eq(schema.payment.tripId, tripId))
    .orderBy(desc(schema.payment.date), desc(schema.payment.createdAt), asc(schema.payment.id));
}

/** Net balances, who owes whom, and whether everyone is square (F22). Never stored. */
export function balancesFor(
  travelerIds: readonly string[],
  costs: readonly TableCost[],
  payments: readonly PaymentRow[],
) {
  const balances = netBalances(travelerIds, costs, payments);
  return {
    balances,
    debts: simplifyDebts(balances),
    // Settled means there was something to settle and now there isn't.
    settled: (costs.length > 0 || payments.length > 0) && isSettled(balances),
  };
}
