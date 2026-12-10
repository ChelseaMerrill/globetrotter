import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { allocate } from "./allocate";
import { netBalances, simplifyDebts, isSettled, type Balance } from "./balances";
import { convertMinor, minorDigits } from "./convert";
import { reconvertCost, reconvertPayment } from "./reconvert";
import {
  equalSplit,
  exactSplit,
  receiptSplit,
  rescaleShares,
  sharesSplit,
  type Share,
} from "./splits";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const amounts = (shares: Share[]) => shares.map((s) => s.amount);
const byId = (shares: Share[]) => Object.fromEntries(shares.map((s) => [s.travelerId, s.amount]));

describe("allocate", () => {
  test("rounds down, then gives leftover cents in list order", () => {
    // P-ScanSummary: €25.20 tax + tip shared by each person's item subtotal.
    expect(allocate(2520, [3988, 3430, 6339, 2463])).toEqual([620, 533, 985, 382]);
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });

  test("never gives a spare cent to someone whose share was already exact", () => {
    // Exact shares are 2, 0.5, 0.5: the cent goes to the second person, not the first.
    expect(allocate(3, [4, 1, 1])).toEqual([2, 1, 0]);
  });

  test("zero weights get nothing", () => {
    expect(allocate(1000, [0, 1, 0, 1])).toEqual([0, 500, 0, 500]);
  });

  test("handles a zero total and rejects impossible input", () => {
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
    expect(allocate(0, [0, 0])).toEqual([0, 0]);
    expect(() => allocate(100, [0, 0])).toThrow();
    expect(() => allocate(100, [])).toThrow();
    expect(() => allocate(10.5, [1])).toThrow();
    expect(() => allocate(100, [-1, 2])).toThrow();
  });

  test("property: parts always sum to the total and stay within a cent of the exact share", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10_000_000, max: 10_000_000 }),
        fc.array(fc.integer({ min: 0, max: 1_000_000 }), { minLength: 1, maxLength: 12 }),
        (total, weights) => {
          fc.pre(sum(weights) > 0);
          const parts = allocate(total, weights);
          expect(sum(parts)).toBe(total);
          parts.forEach((p, i) => {
            const exact = (total * weights[i]) / sum(weights);
            expect(Math.abs(p - exact)).toBeLessThan(1);
          });
        },
      ),
    );
  });
});

describe("splits", () => {
  const crew = ["me", "alex", "priya", "jordan"];

  test("equal: leftover cents go in traveler order", () => {
    // P-Costs: Sintra $282.10 for Me, Alex, Priya; train $106.33 for everyone.
    expect(amounts(equalSplit(28210, ["me", "alex", "priya"]))).toEqual([9404, 9403, 9403]);
    expect(amounts(equalSplit(10633, crew))).toEqual([2659, 2658, 2658, 2658]);
    expect(amounts(equalSplit(134540, crew))).toEqual([33635, 33635, 33635, 33635]);
  });

  test("shares: proportional to share counts", () => {
    const split = sharesSplit(10000, [
      { travelerId: "me", shares: 2 },
      { travelerId: "alex", shares: 1 },
    ]);
    expect(byId(split)).toEqual({ me: 6667, alex: 3333 });
  });

  test("exact: reports what is left to assign", () => {
    expect(
      exactSplit(10000, [
        { travelerId: "me", amount: 6000 },
        { travelerId: "alex", amount: 3000 },
      ]),
    ).toMatchObject({ remaining: 1000, valid: false });
    expect(
      exactSplit(10000, [
        { travelerId: "me", amount: 6000 },
        { travelerId: "alex", amount: 4500 },
      ]),
    ).toMatchObject({ remaining: -500, valid: false });
    const ok = exactSplit(10000, [
      { travelerId: "me", amount: 7000 },
      { travelerId: "alex", amount: 3000 },
    ]);
    expect(ok).toMatchObject({ remaining: 0, valid: true });
    expect(byId(ok.shares)).toEqual({ me: 7000, alex: 3000 });
    expect(exactSplit(100, [{ travelerId: "me", amount: -1 }]).valid).toBe(false);
  });

  test("receipt: lines split evenly, tax and tip by subtotal (P-ScanSummary)", () => {
    const split = receiptSplit({
      order: crew,
      lines: [
        { amount: 3000, travelerIds: ["priya", "alex", "me"] }, // shared plate
        { amount: 2988, travelerIds: ["me"] },
        { amount: 2430, travelerIds: ["alex"] },
        { amount: 5339, travelerIds: ["priya"] },
        { amount: 2463, travelerIds: ["jordan"] },
      ],
      extras: 2520,
    });
    expect(byId(split)).toEqual({ me: 4608, alex: 3963, priya: 7324, jordan: 2845 });
    expect(sum(amounts(split))).toBe(18740);
  });

  test("receipt: a line nobody had is an error", () => {
    expect(() =>
      receiptSplit({ order: ["me"], lines: [{ amount: 100, travelerIds: [] }], extras: 0 }),
    ).toThrow();
  });

  test("property: every method's parts sum to the cost total", () => {
    const people = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 4 }), {
      minLength: 1,
      maxLength: 8,
    });
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50_000_000 }), people, (total, ids) => {
        expect(sum(amounts(equalSplit(total, ids)))).toBe(total);
        const counted = ids.map((travelerId, i) => ({ travelerId, shares: (i % 3) + 1 }));
        expect(sum(amounts(sharesSplit(total, counted)))).toBe(total);
      }),
    );
    fc.assert(
      fc.property(
        people,
        fc.array(fc.integer({ min: 0, max: 100_000 }), { minLength: 1, maxLength: 10 }),
        fc.integer({ min: 0, max: 100_000 }),
        (ids, lineAmounts, extras) => {
          const lines = lineAmounts.map((amount, i) => ({
            amount,
            travelerIds: ids.filter((_, j) => (i + j) % 2 === 0 || ids.length === 1),
          }));
          fc.pre(lines.every((l) => l.travelerIds.length > 0));
          fc.pre(extras === 0 || sum(lineAmounts) > 0);
          const split = receiptSplit({ order: ids, lines, extras });
          expect(sum(amounts(split))).toBe(sum(lineAmounts) + extras);
        },
      ),
    );
  });
});

describe("currency conversion", () => {
  test("knows minor units", () => {
    expect(minorDigits("USD")).toBe(2);
    expect(minorDigits("JPY")).toBe(0);
    expect(minorDigits("ISK")).toBe(0);
  });

  test("converts exactly with decimal rates (P-ScanSummary: €187.40 → $203.33)", () => {
    expect(convertMinor(18740, "EUR", "USD", "1.085")).toBe(20333);
    expect(convertMinor(18740, "EUR", "USD", "1.0850000000")).toBe(20333);
    expect(convertMinor(100000, "JPY", "USD", "0.0067")).toBe(67000);
    expect(convertMinor(1000, "USD", "JPY", "150.25")).toBe(1503); // ¥1502.5 rounds up
    expect(convertMinor(1, "USD", "EUR", "0.5")).toBe(1); // half a cent rounds up
    expect(convertMinor(-1, "USD", "EUR", "0.5")).toBe(-1); // symmetric for refunds
    expect(convertMinor(5000, "USD", "USD", "1")).toBe(5000);
  });

  test("rejects bad rates", () => {
    for (const r of ["", "abc", "-1", "1e3", "0"]) {
      expect(() => convertMinor(100, "EUR", "USD", r)).toThrow();
    }
  });

  test("receipt shares convert to home by rescaling, so they still sum", () => {
    const eur = [
      { travelerId: "me", amount: 4608 },
      { travelerId: "alex", amount: 3963 },
      { travelerId: "priya", amount: 7324 },
      { travelerId: "jordan", amount: 2845 },
    ];
    const usd = rescaleShares(convertMinor(18740, "EUR", "USD", "1.085"), eur);
    expect(byId(usd)).toEqual({ me: 5000, alex: 4300, priya: 7947, jordan: 3086 });
  });
});

describe("re-conversion when home currency changes", () => {
  test("cost: new home total from the original amount; shares keep their proportions", () => {
    const result = reconvertCost(
      {
        amountOrig: 18740,
        currencyOrig: "EUR",
        shares: [
          { travelerId: "me", amount: 5000 },
          { travelerId: "alex", amount: 4300 },
          { travelerId: "priya", amount: 7946 },
          { travelerId: "jordan", amount: 3087 },
        ],
      },
      "GBP",
      "0.84",
    );
    expect(result.amountHome).toBe(15742);
    expect(sum(amounts(result.shares))).toBe(15742);
  });

  test("cost entered in the new home currency goes back to its original amount", () => {
    const result = reconvertCost(
      { amountOrig: 10633, currencyOrig: "USD", shares: equalSplit(11547, ["a", "b", "c"]) },
      "USD",
      "1",
    );
    expect(result.amountHome).toBe(10633);
    expect(amounts(result.shares)).toEqual([3545, 3544, 3544]);
  });

  test("payment", () => {
    expect(reconvertPayment({ amountOrig: 10000, currencyOrig: "USD" }, "EUR", "0.92")).toBe(9200);
  });

  test("property: re-converted shares always sum to the new total", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.integer({ min: 1, max: 6 }),
        fc.integer({ min: 1, max: 5_000_000 }),
        (orig, people, rateMicros) => {
          const ids = Array.from({ length: people }, (_, i) => `p${i}`);
          const rate = (rateMicros / 1_000_000).toFixed(6);
          const result = reconvertCost(
            { amountOrig: orig, currencyOrig: "EUR", shares: equalSplit(orig, ids) },
            "USD",
            rate,
          );
          expect(sum(amounts(result.shares))).toBe(result.amountHome);
        },
      ),
    );
  });
});

describe("balances", () => {
  const crew = ["me", "alex", "priya", "jordan"];
  const dinnerUsd = rescaleShares(
    convertMinor(18740, "EUR", "USD", "1.085"),
    receiptSplit({
      order: crew,
      lines: [
        { amount: 3000, travelerIds: ["me", "alex", "priya"] },
        { amount: 2988, travelerIds: ["me"] },
        { amount: 2430, travelerIds: ["alex"] },
        { amount: 5339, travelerIds: ["priya"] },
        { amount: 2463, travelerIds: ["jordan"] },
      ],
      extras: 2520,
    }),
  );
  // Brief section 8 sample trip, in USD as on P-Costs / P-Balances.
  // The mock-ups were made by hand and round the dinner differently from the
  // receipt summary (no single rule gives both). We follow the build plan's
  // fixed-order rule, which matches P-ScanSummary, so Priya's and Jordan's
  // dinner parts (and their totals) are one cent off P-Costs: $79.47 / $30.86
  // instead of $79.46 / $30.87. Me and Alex match exactly.
  const costs = [
    { paidBy: "me", amount: 134540, shares: equalSplit(134540, crew) },
    { paidBy: "alex", amount: 28210, shares: equalSplit(28210, ["me", "alex", "priya"]) },
    { paidBy: "priya", amount: 20333, shares: dinnerUsd },
    { paidBy: "jordan", amount: 10633, shares: equalSplit(10633, crew) },
  ];
  const payments = [{ from: "priya", to: "me", amount: 10000 }];

  test("sample trip: each person's share matches P-Costs", () => {
    const owed = Object.fromEntries(crew.map((id) => [id, 0]));
    for (const c of costs) for (const s of c.shares) owed[s.travelerId] += s.amount;
    expect(owed).toEqual({ me: 50698, alex: 49996, priya: 53643, jordan: 39379 });
  });

  test("sample trip: net balances and who owes whom match P-Balances", () => {
    const balances = netBalances(crew, costs, payments);
    expect(byIdBalance(balances)).toEqual({
      me: 73842,
      alex: -21786,
      priya: -23310,
      jordan: -28746,
    });
    expect(simplifyDebts(balances)).toEqual([
      { from: "alex", to: "me", amount: 21786 },
      { from: "priya", to: "me", amount: 23310 },
      { from: "jordan", to: "me", amount: 28746 },
    ]);
    expect(isSettled(balances)).toBe(false);
  });

  test("settled once every debt is paid", () => {
    const all = [
      ...payments,
      { from: "alex", to: "me", amount: 21786 },
      { from: "priya", to: "me", amount: 23310 },
      { from: "jordan", to: "me", amount: 28746 },
    ];
    const balances = netBalances(crew, costs, all);
    expect(isSettled(balances)).toBe(true);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  test("rejects a cost whose shares don't add up, and unknown travelers", () => {
    expect(() =>
      netBalances(
        ["a", "b"],
        [{ paidBy: "a", amount: 100, shares: equalSplit(99, ["a", "b"]) }],
        [],
      ),
    ).toThrow();
    expect(() =>
      netBalances(["a"], [{ paidBy: "z", amount: 100, shares: equalSplit(100, ["a"]) }], []),
    ).toThrow();
    expect(() => netBalances(["a"], [], [{ from: "a", to: "z", amount: 1 }])).toThrow();
  });

  test("property: balances sum to zero; simplified debts settle everyone in at most n−1 payments", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const costArb = fc.record({
      paidBy: fc.constantFrom(...ids),
      amount: fc.integer({ min: 0, max: 1_000_000 }),
      who: fc.subarray(ids, { minLength: 1 }),
    });
    const paymentArb = fc.record({
      from: fc.constantFrom(...ids),
      to: fc.constantFrom(...ids),
      amount: fc.integer({ min: 1, max: 500_000 }),
    });
    fc.assert(
      fc.property(
        fc.array(costArb, { maxLength: 15 }),
        fc.array(paymentArb, { maxLength: 5 }),
        (cs, ps) => {
          const balances = netBalances(
            ids,
            cs.map((c) => ({
              paidBy: c.paidBy,
              amount: c.amount,
              shares: equalSplit(c.amount, c.who),
            })),
            ps,
          );
          expect(sum(balances.map((b) => b.amount))).toBe(0);

          const debts = simplifyDebts(balances);
          expect(debts.length).toBeLessThanOrEqual(ids.length - 1);
          const after = byIdBalance(balances);
          for (const d of debts) {
            expect(d.amount).toBeGreaterThan(0);
            expect(d.from).not.toBe(d.to);
            after[d.from] += d.amount;
            after[d.to] -= d.amount;
          }
          expect(Object.values(after).every((v) => v === 0)).toBe(true);
        },
      ),
    );
  });
});

function byIdBalance(balances: Balance[]) {
  return Object.fromEntries(balances.map((b) => [b.travelerId, b.amount]));
}
