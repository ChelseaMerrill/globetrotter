/** Digits after the decimal point for a currency's minor unit (USD 2, JPY 0). */
export function minorDigits(currency: string): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits!;
}

/** Parses a positive decimal rate like "1.085" into an exact fraction. */
function parseRate(rate: string): { num: bigint; den: bigint } {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(rate.trim());
  if (!m) throw new RangeError(`Bad exchange rate: "${rate}"`);
  const frac = m[2] ?? "";
  const num = BigInt(m[1] + frac);
  if (num === 0n) throw new RangeError("Exchange rate can't be zero");
  return { num, den: 10n ** BigInt(frac.length) };
}

/**
 * Converts minor units of `from` into minor units of `to`, where `rate` is
 * units of `to` per 1 unit of `from` (as stored in `fx_rate`). Rounds half
 * away from zero, using exact integer math.
 */
export function convertMinor(amount: number, from: string, to: string, rate: string): number {
  if (!Number.isSafeInteger(amount)) throw new RangeError(`Amount must be whole minor units`);
  const { num, den } = parseRate(rate);
  const sign = amount < 0 ? -1n : 1n;
  const n = BigInt(Math.abs(amount)) * num * 10n ** BigInt(minorDigits(to));
  const d = den * 10n ** BigInt(minorDigits(from));
  const result = (2n * n + d) / (2n * d); // round half up on the absolute value
  return Number(sign * result);
}
