/**
 * Splits an integer amount of minor units (cents) in proportion to integer
 * weights, so the parts always add up to exactly `total`.
 *
 * Each part starts as its exact share rounded down; the cents left over go
 * one each to people in list order ("fixed order", build plan section 2),
 * skipping anyone whose share was already exact. Every part stays within one
 * cent of its exact share. Exact integer math throughout.
 */
export function allocate(total: number, weights: readonly number[]): number[] {
  if (!Number.isSafeInteger(total)) throw new RangeError(`Total must be whole cents: ${total}`);
  if (weights.length === 0) throw new RangeError("Nobody to split between");
  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 0) throw new RangeError(`Bad weight: ${w}`);
  }

  if (total < 0) return allocate(-total, weights).map((p) => (p === 0 ? 0 : -p));

  const weightSum = weights.reduce((a, b) => a + BigInt(b), 0n);
  if (weightSum === 0n) {
    if (total === 0) return weights.map(() => 0);
    throw new RangeError("Can't split a non-zero amount with all-zero weights");
  }

  const T = BigInt(total);
  const parts = weights.map((w) => (T * BigInt(w)) / weightSum);
  const remainders = weights.map((w) => (T * BigInt(w)) % weightSum);

  let leftover = Number(T - parts.reduce((a, b) => a + b, 0n));
  const order = weights.map((_, i) => i).filter((i) => remainders[i] > 0n);
  for (const i of order) {
    if (leftover === 0) break;
    parts[i] += 1n;
    leftover--;
  }
  return parts.map(Number);
}
