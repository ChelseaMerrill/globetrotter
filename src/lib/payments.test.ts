import { describe, expect, test } from "vitest";
import { balanceBars, owed, parsePaymentInput, paymentEffect, stampDate } from "./payments";

const people = ["me", "alex", "priya"];

describe("parsePaymentInput", () => {
  const raw = { from: "alex", to: "me", amount: "120.00", date: "2027-06-18" };
  test("valid", () => {
    expect(parsePaymentInput(raw, people, "USD")).toEqual({
      ok: true,
      value: { from: "alex", to: "me", amount: 12000, date: "2027-06-18" },
    });
  });
  test("errors", () => {
    const r = parsePaymentInput({ from: "x", to: "x", amount: "0", date: "soon" }, people, "USD");
    expect(r.ok ? {} : r.errors).toEqual({
      from: "Pick who paid.",
      to: "Pick who they paid.",
      amount: "Enter the amount paid.",
      date: "Pick a date.",
    });
    const same = parsePaymentInput({ ...raw, to: "alex" }, people, "USD");
    expect(same.ok ? null : same.errors.to).toBe("Pick two different people.");
    const jpy = parsePaymentInput({ ...raw, amount: "1.5" }, people, "JPY");
    expect(jpy.ok).toBe(false);
  });
});

test("owed and paymentEffect", () => {
  const debts = [{ from: "alex", to: "me", amount: 21786 }];
  expect(owed(debts, "alex", "me")).toBe(21786);
  expect(owed(debts, "me", "alex")).toBe(0);
  expect(paymentEffect(21786, 12000)).toEqual({ kind: "left", amount: 9786 });
  expect(paymentEffect(21786, 21786)).toEqual({ kind: "settles", amount: 0 });
  expect(paymentEffect(0, 500)).toEqual({ kind: "over", amount: 500 });
});

test("balanceBars: biggest fills its half", () => {
  const bars = balanceBars([
    { travelerId: "me", amount: 73842 },
    { travelerId: "alex", amount: -21786 },
    { travelerId: "priya", amount: 0 },
  ]);
  expect(bars.map((b) => [b.state, Number(b.width.toFixed(1))])).toEqual([
    ["back", 50],
    ["owes", 14.8],
    ["settled", 0],
  ]);
  expect(balanceBars([{ travelerId: "me", amount: 0 }])[0].width).toBe(0);
});

test("stampDate", () => {
  expect(stampDate("2027-06-24")).toBe("24 · VI · 27");
  expect(stampDate("2026-12-01")).toBe("1 · XII · 26");
});
