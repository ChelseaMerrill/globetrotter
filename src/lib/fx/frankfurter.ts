/** Frankfurter: free ECB reference rates, historical by date (build plan). */
const BASE_URL = "https://api.frankfurter.dev/v1";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[A-Z]{3}$/;

/** A JS number as a plain decimal string (no exponent), for `numeric` columns. */
export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError(`Bad rate: ${rate}`);
  return rate.toFixed(10).replace(/\.?0+$/, "");
}

/**
 * The rate for one pair on one date. Weekends and holidays return the last
 * published rate and its own date. Null if no rate exists for the date
 * (before 1999, or in the future); throws if Frankfurter can't be reached.
 */
export async function fetchFrankfurterRate(
  date: string,
  base: string,
  quote: string,
): Promise<{ date: string; rate: string } | null> {
  if (!DATE.test(date) || !CODE.test(base) || !CODE.test(quote)) {
    throw new RangeError(`Bad rate request: ${date} ${base}→${quote}`);
  }
  const url = `${BASE_URL}/${date}?base=${base}&symbols=${quote}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Frankfurter ${res.status}`);

  const body = (await res.json()) as { date?: unknown; rates?: Record<string, unknown> };
  const rate = body.rates?.[quote];
  if (typeof body.date !== "string" || !DATE.test(body.date) || typeof rate !== "number") {
    throw new Error("Unexpected answer from Frankfurter");
  }
  return { date: body.date, rate: formatRate(rate) };
}
