import "server-only";
import { and, desc, eq, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { fetchFrankfurterRate } from "@/lib/fx/frankfurter";
import { resolveRate, type RateStore, type ResolvedRate } from "@/lib/fx/resolve-rate";
import { convertMinor } from "@/lib/money/convert";

/** `numeric` comes back padded ("1.0801000000"); keep rates tidy. */
const tidy = (rate: string) => (rate.includes(".") ? rate.replace(/\.?0+$/, "") : rate);

const store: RateStore = {
  async get(date, base, quote) {
    const [row] = await db()
      .select({ rate: schema.fxRate.rate })
      .from(schema.fxRate)
      .where(
        and(
          eq(schema.fxRate.date, date),
          eq(schema.fxRate.base, base),
          eq(schema.fxRate.quote, quote),
        ),
      )
      .limit(1);
    return row ? tidy(row.rate) : null;
  },
  async latestOnOrBefore(date, base, quote) {
    const [row] = await db()
      .select({ date: schema.fxRate.date, rate: schema.fxRate.rate })
      .from(schema.fxRate)
      .where(
        and(
          eq(schema.fxRate.base, base),
          eq(schema.fxRate.quote, quote),
          lte(schema.fxRate.date, date),
        ),
      )
      .orderBy(desc(schema.fxRate.date))
      .limit(1);
    return row ? { date: row.date, rate: tidy(row.rate) } : null;
  },
  async put(rows) {
    await db().insert(schema.fxRate).values(rows).onConflictDoNothing();
  },
};

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Units of `quote` per 1 `base` on `date` (YYYY-MM-DD); see resolveRate. */
export function getRate(base: string, quote: string, date: string): Promise<ResolvedRate | null> {
  return resolveRate({ base, quote, date, today: todayUtc() }, store, fetchFrankfurterRate);
}

export type Conversion = {
  amountOrig: number;
  currencyOrig: string;
  amountHome: number;
  homeCurrency: string;
} & ResolvedRate;

/**
 * Converts an entered amount into home currency at the date's rate. Used for
 * the live preview while typing and again on save, so the server never
 * trusts a client-side figure. Null when no rate is available at all.
 */
export async function convertToHome(input: {
  amountOrig: number;
  currencyOrig: string;
  homeCurrency: string;
  date: string;
}): Promise<Conversion | null> {
  const rate = await getRate(input.currencyOrig, input.homeCurrency, input.date);
  if (!rate) return null;
  const amountHome = convertMinor(
    input.amountOrig,
    input.currencyOrig,
    input.homeCurrency,
    rate.rate,
  );
  return { ...input, amountHome, ...rate };
}
