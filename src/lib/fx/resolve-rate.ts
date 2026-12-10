/** Where a rate came from, so the UI can say so (issue #18). */
export type RateKind =
  /** The rate in effect on the cost's date. */
  | "exact"
  /** The cost's date is in the future: today's rate, to be treated as an estimate. */
  | "estimate"
  /** Rates were unavailable: the latest saved rate on or before the date. */
  | "fallback";

export type ResolvedRate = {
  /** Units of `quote` per 1 unit of `base`, as a plain decimal string. */
  rate: string;
  /** The date the rate was published for (weekends use the Friday before). */
  rateDate: string;
  kind: RateKind;
};

/** Saved rates (the `fx_rate` table). Dates are `YYYY-MM-DD`. */
export type RateStore = {
  get(date: string, base: string, quote: string): Promise<string | null>;
  latestOnOrBefore(
    date: string,
    base: string,
    quote: string,
  ): Promise<{ date: string; rate: string } | null>;
  put(rows: { date: string; base: string; quote: string; rate: string }[]): Promise<void>;
};

/** Live rates: null when none is published for that date; throws when unreachable. */
export type RateSource = (
  date: string,
  base: string,
  quote: string,
) => Promise<{ date: string; rate: string } | null>;

/**
 * The rate to convert `base` into `quote` on `date`: saved rate first, then
 * the live source (saving what it returns), then the latest saved rate as a
 * flagged fallback. Null when there's nothing at all to go on.
 */
export async function resolveRate(
  { base, quote, date, today }: { base: string; quote: string; date: string; today: string },
  store: RateStore,
  source: RateSource,
): Promise<ResolvedRate | null> {
  if (base === quote) return { rate: "1", rateDate: date, kind: "exact" };

  const future = date > today;
  const asOf = future ? today : date;
  const kind = future ? "estimate" : "exact";

  // Today's entry may still change until the ECB publishes, so only past
  // dates are trusted from the cache under the date that was asked for.
  if (asOf < today) {
    const cached = await store.get(asOf, base, quote);
    // Saved under the asked-for date: the rate in effect that day.
    if (cached) return { rate: cached, rateDate: asOf, kind };
  }

  let live: { date: string; rate: string } | null = null;
  try {
    live = await source(asOf, base, quote);
  } catch {
    live = null;
  }

  if (live) {
    const rows = [{ date: live.date, base, quote, rate: live.rate }];
    if (asOf < today && asOf !== live.date) rows.push({ date: asOf, base, quote, rate: live.rate });
    await store.put(rows);
    return { rate: live.rate, rateDate: live.date, kind };
  }

  const saved = await store.latestOnOrBefore(asOf, base, quote);
  return saved ? { rate: saved.rate, rateDate: saved.date, kind: "fallback" } : null;
}
