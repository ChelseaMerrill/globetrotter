import { describe, expect, test } from "vitest";
import { resolveRate, type RateStore, type RateSource } from "./resolve-rate";

type Row = { date: string; base: string; quote: string; rate: string };

function fakeStore(rows: Row[] = []): RateStore & { rows: Row[] } {
  return {
    rows,
    async get(date, base, quote) {
      return (
        rows.find((r) => r.date === date && r.base === base && r.quote === quote)?.rate ?? null
      );
    },
    async latestOnOrBefore(date, base, quote) {
      const hits = rows
        .filter((r) => r.base === base && r.quote === quote && r.date <= date)
        .sort((a, b) => b.date.localeCompare(a.date));
      return hits[0] ? { date: hits[0].date, rate: hits[0].rate } : null;
    },
    async put(newRows) {
      for (const r of newRows) {
        if (!rows.some((x) => x.date === r.date && x.base === r.base && x.quote === r.quote))
          rows.push(r);
      }
    },
  };
}

function fakeSource(answers: Record<string, { date: string; rate: string } | Error>) {
  const calls: string[] = [];
  const source: RateSource = async (date, base, quote) => {
    const key = `${date}:${base}:${quote}`;
    calls.push(key);
    const a = answers[key];
    if (a instanceof Error) throw a;
    return a ?? null;
  };
  return { source, calls };
}

const today = "2026-12-09";

describe("resolveRate", () => {
  test("same currency is always 1, no lookups", async () => {
    const { source, calls } = fakeSource({});
    expect(
      await resolveRate(
        { base: "USD", quote: "USD", date: "2027-06-16", today },
        fakeStore(),
        source,
      ),
    ).toEqual({
      rate: "1",
      rateDate: "2027-06-16",
      kind: "exact",
    });
    expect(calls).toEqual([]);
  });

  test("uses the cache before the network", async () => {
    const store = fakeStore([{ date: "2026-11-02", base: "EUR", quote: "USD", rate: "1.0812" }]);
    const { source, calls } = fakeSource({});
    const r = await resolveRate(
      { base: "EUR", quote: "USD", date: "2026-11-02", today },
      store,
      source,
    );
    expect(r).toEqual({ rate: "1.0812", rateDate: "2026-11-02", kind: "exact" });
    expect(calls).toEqual([]);
  });

  test("fetches, then caches under the asked date and the rate's own date (weekend → Friday)", async () => {
    const store = fakeStore();
    const { source, calls } = fakeSource({
      "2026-12-05:EUR:USD": { date: "2026-12-04", rate: "1.0801" },
    });
    const r = await resolveRate(
      { base: "EUR", quote: "USD", date: "2026-12-05", today },
      store,
      source,
    );
    expect(r).toEqual({ rate: "1.0801", rateDate: "2026-12-04", kind: "exact" });
    expect(store.rows.map((x) => x.date).sort()).toEqual(["2026-12-04", "2026-12-05"]);

    await resolveRate({ base: "EUR", quote: "USD", date: "2026-12-05", today }, store, source);
    expect(calls).toHaveLength(1); // second lookup came from the cache
  });

  test("today's rate isn't cached under today until the ECB has published it", async () => {
    const store = fakeStore();
    const { source } = fakeSource({ [`${today}:EUR:USD`]: { date: "2026-12-08", rate: "1.08" } });
    await resolveRate({ base: "EUR", quote: "USD", date: today, today }, store, source);
    expect(store.rows.map((x) => x.date)).toEqual(["2026-12-08"]);
  });

  test("future dates use today's rate and are marked as estimates", async () => {
    const store = fakeStore();
    const { source, calls } = fakeSource({ [`${today}:EUR:USD`]: { date: today, rate: "1.085" } });
    const r = await resolveRate(
      { base: "EUR", quote: "USD", date: "2027-06-16", today },
      store,
      source,
    );
    expect(r).toEqual({ rate: "1.085", rateDate: today, kind: "estimate" });
    expect(calls).toEqual([`${today}:EUR:USD`]);
    expect(store.rows.map((x) => x.date)).toEqual([today]); // never cached under the future date
  });

  test("network down: falls back to the latest cached rate, flagged", async () => {
    const store = fakeStore([
      { date: "2026-10-01", base: "EUR", quote: "USD", rate: "1.07" },
      { date: "2026-11-20", base: "EUR", quote: "USD", rate: "1.09" },
      { date: "2026-12-20", base: "EUR", quote: "USD", rate: "1.11" }, // after the date: not used
    ]);
    const { source } = fakeSource({ "2026-12-01:EUR:USD": new Error("offline") });
    const r = await resolveRate(
      { base: "EUR", quote: "USD", date: "2026-12-01", today },
      store,
      source,
    );
    expect(r).toEqual({ rate: "1.09", rateDate: "2026-11-20", kind: "fallback" });
  });

  test("no rate published (e.g. before 1999): falls back the same way", async () => {
    const { source } = fakeSource({});
    const r = await resolveRate(
      { base: "EUR", quote: "USD", date: "1990-01-01", today },
      fakeStore(),
      source,
    );
    expect(r).toBeNull();
  });

  test("nothing to fall back on: null", async () => {
    const { source } = fakeSource({ "2026-12-01:EUR:USD": new Error("offline") });
    expect(
      await resolveRate(
        { base: "EUR", quote: "USD", date: "2026-12-01", today },
        fakeStore(),
        source,
      ),
    ).toBeNull();
  });
});
