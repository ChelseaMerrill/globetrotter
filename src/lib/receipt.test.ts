import { describe, expect, test } from "vitest";
import {
  blanks,
  isUnreadable,
  receiptMoney,
  splitReceipt,
  toDraft,
  totalsCheck,
  type ReceiptDraft,
  type ReceiptReading,
} from "./receipt";

const reading = (more: Partial<ReceiptReading> = {}): ReceiptReading => ({
  readable: true,
  merchant: "  Cervejaria   Ramiro ",
  date: "2027-06-16",
  currency: "eur",
  items: [
    { name: "Gambas al ajillo", quantity: 2, price: "38.00" },
    { name: "Carabineiro", quantity: 1, price: "42,50" },
    { name: null, quantity: null, price: null },
  ],
  subtotal: "80.50",
  tax: null,
  tip: "8.00",
  total: "€88.50",
  ...more,
});

describe("receiptMoney", () => {
  test("decimal styles and symbols", () => {
    expect(receiptMoney("38.00", "EUR")).toBe(3800);
    expect(receiptMoney("42,5", "EUR")).toBe(4250);
    expect(receiptMoney("1.234,50", "EUR")).toBe(123450);
    expect(receiptMoney("1,234.50", "USD")).toBe(123450);
    expect(receiptMoney("¥1,200", "JPY")).toBe(1200);
    expect(receiptMoney(null, "EUR")).toBeNull();
    expect(receiptMoney("n/a", "EUR")).toBeNull();
  });
});

describe("toDraft", () => {
  test("normalizes text, currency and amounts", () => {
    const d = toDraft(reading(), "USD");
    expect(d).toMatchObject({
      merchant: "Cervejaria Ramiro",
      date: "2027-06-16",
      currency: "EUR",
      subtotal: 8050,
      tax: null,
      tip: 800,
      total: 8850,
    });
    expect(d.lines).toEqual([
      { name: "Gambas al ajillo", quantity: 2, amount: 3800 },
      { name: "Carabineiro", quantity: 1, amount: 4250 },
      { name: "", quantity: 1, amount: null },
    ]);
    expect(blanks(d)).toEqual(["line 3 name", "line 3 price"]);
  });

  test("unknown currency and bad date fall back", () => {
    const d = toDraft(reading({ currency: "€€", date: "16/06/2027" }), "GBP");
    expect(d.currency).toBe("GBP");
    expect(d.date).toBeNull();
  });

  test("unreadable", () => {
    const empty = reading({ items: [], total: null });
    expect(isUnreadable(empty, toDraft(empty, "EUR"))).toBe(true);
    const flagged = reading({ readable: false });
    expect(isUnreadable(flagged, toDraft(flagged, "EUR"))).toBe(true);
    expect(isUnreadable(reading(), toDraft(reading(), "EUR"))).toBe(false);
  });
});

describe("totalsCheck", () => {
  const base = toDraft(reading({ items: reading().items.slice(0, 2) }), "EUR");
  test("matches with tax added or included", () => {
    expect(totalsCheck(base).ok).toBe(true);
    expect(totalsCheck({ ...base, tax: 500, total: 9350 }).ok).toBe(true);
    expect(totalsCheck({ ...base, tax: 500 }).ok).toBe(true); // tax included in prices
  });
  test("flags a gap", () => {
    const r = totalsCheck({ ...base, total: 10020 });
    expect(r).toMatchObject({ ok: false, off: 1170 });
    expect(!r.ok && r.message).toBe("Items + tax + tip = €88.50, receipt says €100.20.");
  });
});

describe("splitReceipt", () => {
  // Flow 6: dinner at Cervejaria Ramiro, €187.40.
  const all = ["me", "alex", "priya", "jordan"];
  const line = (name: string, amount: number, travelerIds: string[]) => ({
    name,
    quantity: 1,
    amount,
    travelerIds,
  });
  const ramiro: ReceiptDraft = {
    merchant: "Cervejaria Ramiro",
    date: "2027-06-16",
    currency: "EUR",
    lines: [
      line("Gambas al ajillo", 3800, ["alex", "me"]),
      line("Carabineiro", 4250, ["priya"]),
      line("Amêijoas", 2400, all),
      line("Prego no pão", 1800, all),
      line("Alvarinho", 2800, ["me", "priya", "jordan"]),
      line("Imperial", 750, ["alex", "jordan"]),
      line("Pão e manteiga", 420, []),
    ],
    subtotal: 16220,
    tax: 895,
    tip: 1625,
    total: 18740,
  };

  test("lines evenly, tax and tip in proportion, exact to the cent", () => {
    const r = splitReceipt(ramiro, all);
    expect(r.unassigned).toEqual([6]);
    const done = splitReceipt(
      { ...ramiro, lines: ramiro.lines.map((l, i) => (i === 6 ? { ...l, travelerIds: all } : l)) },
      all,
    );
    expect(done.unassigned).toEqual([]);
    expect(done.split.map((p) => [p.travelerId, p.items, p.extras, p.total])).toEqual([
      ["me", 3989, 620, 4609],
      ["alex", 3430, 533, 3963],
      ["priya", 6338, 985, 7323],
      ["jordan", 2463, 382, 2845],
    ]);
    expect(done.split.reduce((a, p) => a + p.total, 0)).toBe(18740);
    expect(done.extrasTotal).toBe(2520);
    expect(done.rate).toBeCloseTo(0.155, 3);
  });

  test("people with nothing are left out; no total means items only", () => {
    const r = splitReceipt(
      { ...ramiro, total: null, lines: [line("Carabineiro", 4250, ["priya"])] },
      all,
    );
    expect(r.split).toEqual([{ travelerId: "priya", items: 4250, extras: 0, total: 4250 }]);
  });
});
