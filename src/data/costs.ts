import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getHomeCurrency } from "@/data/settings";
import { requireOwner } from "@/lib/auth-guard";
import type { CostCategory } from "@/lib/categories";
import type { TableCost } from "@/lib/cost-table";
import type { SplitMethod } from "@/lib/costs";
import { fileUrl } from "@/lib/files";
import { isTripId } from "./trips";

export type EditableCost = {
  id: string;
  description: string;
  date: string;
  category: CostCategory;
  currency: string;
  amountOrig: number;
  amountHome: number;
  homeCurrency: string;
  paidBy: string;
  method: SplitMethod;
  itemId: string | null;
  receiptUrl: string | null;
  shares: { travelerId: string; amountOrig: number; shares: number | null }[];
};

/** Everything the Add/Edit cost form needs besides the trip itself. */
export async function getCostForm(tripId: string, costId?: string) {
  await requireOwner();
  const [homeCurrency, items, [last]] = await Promise.all([
    getHomeCurrency(),
    db()
      .select({
        id: schema.itineraryItem.id,
        title: schema.itineraryItem.title,
        startDate: schema.itineraryItem.startDate,
      })
      .from(schema.itineraryItem)
      .where(eq(schema.itineraryItem.tripId, tripId))
      .orderBy(asc(schema.itineraryItem.startDate), asc(schema.itineraryItem.startTime)),
    // A new cost starts in the currency of the trip's latest cost (likely the local one).
    db()
      .select({ currency: schema.cost.currencyOrig })
      .from(schema.cost)
      .where(eq(schema.cost.tripId, tripId))
      .orderBy(desc(schema.cost.createdAt))
      .limit(1),
  ]);

  let cost: EditableCost | null = null;
  if (costId) {
    if (!isTripId(costId)) return null;
    const [row] = await db()
      .select()
      .from(schema.cost)
      .where(and(eq(schema.cost.id, costId), eq(schema.cost.tripId, tripId)))
      .limit(1);
    if (!row) return null;
    const shares = await db()
      .select({
        travelerId: schema.costShare.travelerId,
        amountOrig: schema.costShare.amountOrig,
        shares: schema.costShare.shares,
      })
      .from(schema.costShare)
      .where(eq(schema.costShare.costId, costId));
    cost = {
      id: row.id,
      description: row.description,
      date: row.date,
      category: row.category,
      currency: row.currencyOrig,
      amountOrig: row.amountOrig,
      amountHome: row.amountHome,
      homeCurrency: row.homeCurrency,
      paidBy: row.paidBy,
      // Receipt-scanned costs are edited as exact amounts.
      method: row.splitMethod === "itemized" ? "exact" : row.splitMethod,
      itemId: row.itemId,
      receiptUrl: row.receiptBlob ? fileUrl(row.receiptBlob) : null,
      shares,
    };
  }

  return {
    homeCurrency,
    defaultCurrency: cost?.currency ?? last?.currency ?? homeCurrency,
    items,
    cost,
  };
}

/** The trip's costs, newest first, each with everyone's part in home currency. */
export async function listCosts(tripId: string): Promise<TableCost[]> {
  await requireOwner();
  const [rows, shares] = await Promise.all([
    db()
      .select({
        id: schema.cost.id,
        description: schema.cost.description,
        date: schema.cost.date,
        category: schema.cost.category,
        amount: schema.cost.amountHome,
        paidBy: schema.cost.paidBy,
        method: schema.cost.splitMethod,
        receipt: schema.cost.receiptBlob,
      })
      .from(schema.cost)
      .where(eq(schema.cost.tripId, tripId))
      .orderBy(desc(schema.cost.date), desc(schema.cost.createdAt)),
    db()
      .select({
        costId: schema.costShare.costId,
        travelerId: schema.costShare.travelerId,
        amount: schema.costShare.amountHome,
      })
      .from(schema.costShare)
      .innerJoin(schema.cost, eq(schema.cost.id, schema.costShare.costId))
      .innerJoin(schema.traveler, eq(schema.traveler.id, schema.costShare.travelerId))
      .where(eq(schema.cost.tripId, tripId))
      .orderBy(asc(schema.traveler.sortOrder)),
  ]);
  const byCost = Map.groupBy(shares, (s) => s.costId);
  return rows.map(({ receipt, ...c }) => ({
    ...c,
    receiptUrl: receipt ? fileUrl(receipt) : null,
    shares: (byCost.get(c.id) ?? []).map(({ travelerId, amount }) => ({ travelerId, amount })),
  }));
}
