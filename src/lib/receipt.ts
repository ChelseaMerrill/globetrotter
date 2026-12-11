import { z } from "zod";
import { isCurrencyCode } from "./currencies";
import { formatMoney, parseMoney } from "./money/format";
import { allocate } from "./money/allocate";
import { equalSplit } from "./money/splits";
import { isIsoDate } from "./trips";

/**
 * What Claude returns for a receipt photo (F24). Money stays as the decimal
 * text printed on the receipt so nothing is lost to floating point; anything
 * that can't be read is null.
 */
export const ReceiptReading = z.object({
  readable: z
    .boolean()
    .describe("False if the photo is not a receipt, or too blurry or cut off to read."),
  merchant: z.string().nullable().describe("Business name as printed."),
  date: z.string().nullable().describe("Purchase date as YYYY-MM-DD."),
  currency: z.string().nullable().describe("ISO 4217 code, e.g. EUR, inferred from symbols."),
  items: z.array(
    z.object({
      name: z.string().nullable(),
      quantity: z.number().nullable(),
      price: z
        .string()
        .nullable()
        .describe("Line total (quantity × unit price) as printed, e.g. 38.00."),
    }),
  ),
  subtotal: z.string().nullable(),
  tax: z.string().nullable().describe("Tax added on top of the subtotal; null if included."),
  tip: z.string().nullable().describe("Tip or service charge."),
  total: z.string().nullable().describe("Amount paid."),
});
export type ReceiptReading = z.infer<typeof ReceiptReading>;

/**
 * A line as the review screen edits it: amounts in minor units, null =
 * couldn't read. `travelerIds` are who had it (assign step).
 */
export type DraftLine = {
  name: string;
  quantity: number;
  amount: number | null;
  travelerIds?: string[];
};

/** The editable receipt kept in `receipt_draft.extracted`. */
export type ReceiptDraft = {
  merchant: string;
  date: string | null;
  currency: string;
  lines: DraftLine[];
  subtotal: number | null;
  tax: number | null;
  tip: number | null;
  total: number | null;
};

/** Decimal text from a receipt ("1.234,50", "€38.00") → minor units, or null. */
export function receiptMoney(text: string | null, currency: string): number | null {
  if (text === null) return null;
  let t = text.replace(/[^\d.,-]/g, "");
  // "1.234,50" and "38,00": the last separator followed by 1–2 digits is the decimal point.
  const m = /^(.*?)([.,])(\d{1,2})$/.exec(t);
  t = m ? `${m[1].replace(/[.,]/g, "")}.${m[3]}` : t.replace(/[.,]/g, "");
  return parseMoney(t, currency);
}

/**
 * Turns Claude's reading into a draft. `fallbackCurrency` is used when the
 * receipt shows none (usually the trip's last cost currency).
 */
export function toDraft(reading: ReceiptReading, fallbackCurrency: string): ReceiptDraft {
  const code = reading.currency?.trim().toUpperCase() ?? "";
  const currency = isCurrencyCode(code) ? code : fallbackCurrency;
  const money = (t: string | null) => receiptMoney(t, currency);
  return {
    merchant: (reading.merchant ?? "").trim().replace(/\s+/g, " ").slice(0, 120),
    date: reading.date && isIsoDate(reading.date) ? reading.date : null,
    currency,
    lines: reading.items.map((i) => ({
      name: (i.name ?? "").trim().slice(0, 120),
      quantity:
        i.quantity && Number.isInteger(i.quantity) && i.quantity > 0 && i.quantity < 1000
          ? i.quantity
          : 1,
      amount: money(i.price),
    })),
    subtotal: money(reading.subtotal),
    tax: money(reading.tax),
    tip: money(reading.tip),
    total: money(reading.total),
  };
}

/** A reading too poor to review: not a receipt, or nothing priced and no total. */
export function isUnreadable(reading: ReceiptReading, draft: ReceiptDraft) {
  return !reading.readable || (draft.total === null && !draft.lines.some((l) => l.amount !== null));
}

/** Fields the owner must fill in, for highlighting ("2 fields couldn't be read"). */
export function blanks(d: ReceiptDraft) {
  const out: string[] = [];
  d.lines.forEach((l, i) => {
    if (!l.name) out.push(`line ${i + 1} name`);
    if (l.amount === null) out.push(`line ${i + 1} price`);
  });
  if (d.total === null) out.push("total");
  return out;
}

/**
 * Items + tax + tip against the printed total. Tax is often included in
 * prices, so a match either way counts.
 */
export function totalsCheck(d: ReceiptDraft) {
  const items = d.lines.reduce((a, l) => a + (l.amount ?? 0), 0);
  const computed = items + (d.tax ?? 0) + (d.tip ?? 0);
  if (d.total === null) return { ok: true as const, computed };
  if (computed === d.total || items + (d.tip ?? 0) === d.total) {
    return { ok: true as const, computed };
  }
  return {
    ok: false as const,
    computed,
    off: d.total - computed,
    message: `Items + tax + tip = ${formatMoney(computed, d.currency)}, receipt says ${formatMoney(d.total, d.currency)}.`,
  };
}

export type PersonSplit = { travelerId: string; items: number; extras: number; total: number };

/**
 * Who pays what for an assigned receipt (F25). Each line is shared evenly by
 * the people who had it; everything else on the total (tax, tip, service) is
 * shared in proportion to each person's items. Parts add up to the total
 * exactly. Returns people in trip `order`, plus lines nobody has yet.
 */
export function splitReceipt(d: ReceiptDraft, order: readonly string[]) {
  const items = new Map<string, number>();
  const unassigned: number[] = [];
  d.lines.forEach((line, i) => {
    const who = order.filter((id) => line.travelerIds?.includes(id));
    if (!who.length) {
      unassigned.push(i);
      return;
    }
    equalSplit(line.amount ?? 0, who).forEach((s) =>
      items.set(s.travelerId, (items.get(s.travelerId) ?? 0) + s.amount),
    );
  });
  const itemsTotal = d.lines.reduce((a, l) => a + (l.amount ?? 0), 0);
  const total = d.total ?? itemsTotal;
  const extrasTotal = total - itemsTotal;
  const people = order.filter((id) => items.has(id));
  const weights = people.map((id) => items.get(id)!);
  const extras =
    people.length && (extrasTotal === 0 || weights.some((w) => w > 0))
      ? allocate(extrasTotal, weights)
      : people.map(() => 0);
  const split: PersonSplit[] = people.map((id, i) => ({
    travelerId: id,
    items: items.get(id)!,
    extras: extras[i],
    total: items.get(id)! + extras[i],
  }));
  return {
    split,
    unassigned,
    itemsTotal,
    extrasTotal,
    total,
    /** Tax and tip as a share of the items, e.g. 0.155. */
    rate: itemsTotal > 0 ? extrasTotal / itemsTotal : 0,
  };
}
