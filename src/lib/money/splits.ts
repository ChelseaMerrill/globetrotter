import { allocate } from "./allocate";

/** One person's exact part of a cost, in minor units. */
export type Share = { travelerId: string; amount: number };

/** Equal parts; spare cents go to the first people in `travelerIds`. */
export function equalSplit(total: number, travelerIds: readonly string[]): Share[] {
  const parts = allocate(
    total,
    travelerIds.map(() => 1),
  );
  return travelerIds.map((travelerId, i) => ({ travelerId, amount: parts[i] }));
}

/** Parts in proportion to whole share counts (e.g. 2 shares vs 1). */
export function sharesSplit(
  total: number,
  counts: readonly { travelerId: string; shares: number }[],
): Share[] {
  const parts = allocate(
    total,
    counts.map((c) => c.shares),
  );
  return counts.map((c, i) => ({ travelerId: c.travelerId, amount: parts[i] }));
}

/**
 * Exact amounts typed in by hand. `remaining` is what's still to assign
 * (negative when over-assigned); only `valid` splits can be saved.
 */
export function exactSplit(total: number, entered: readonly Share[]) {
  const assigned = entered.reduce((a, s) => a + s.amount, 0);
  const remaining = total - assigned;
  const valid =
    remaining === 0 && entered.every((s) => Number.isSafeInteger(s.amount) && s.amount >= 0);
  return { shares: entered.map((s) => ({ ...s })), remaining, valid };
}

export type ReceiptLine = { amount: number; travelerIds: readonly string[] };

/**
 * Receipt split: each line is shared evenly by the people who had it; tax and
 * tip (`extras`) are shared in proportion to each person's item subtotal.
 * Amounts are in the receipt's currency. Returns everyone who had something,
 * in `order`.
 */
export function receiptSplit({
  order,
  lines,
  extras,
}: {
  order: readonly string[];
  lines: readonly ReceiptLine[];
  extras: number;
}): Share[] {
  const subtotal = new Map<string, number>();
  for (const line of lines) {
    if (line.travelerIds.length === 0) throw new RangeError("Every line needs at least one person");
    for (const id of line.travelerIds) {
      if (!order.includes(id)) throw new RangeError(`Unknown traveler: ${id}`);
    }
    const sorted = order.filter((id) => line.travelerIds.includes(id));
    equalSplit(line.amount, sorted).forEach((s) =>
      subtotal.set(s.travelerId, (subtotal.get(s.travelerId) ?? 0) + s.amount),
    );
  }

  const people = order.filter((id) => subtotal.has(id));
  if (people.length === 0) {
    if (extras !== 0) throw new RangeError("Tax and tip need at least one line");
    return [];
  }
  const extraParts = allocate(
    extras,
    people.map((id) => subtotal.get(id)!),
  );
  return people.map((id, i) => ({ travelerId: id, amount: subtotal.get(id)! + extraParts[i] }));
}

/**
 * Same people, same proportions, new total. Used when a foreign-currency
 * split is converted to home currency, and when the home currency changes.
 */
export function rescaleShares(newTotal: number, shares: readonly Share[]): Share[] {
  const parts = allocate(
    newTotal,
    shares.map((s) => s.amount),
  );
  return shares.map((s, i) => ({ travelerId: s.travelerId, amount: parts[i] }));
}
