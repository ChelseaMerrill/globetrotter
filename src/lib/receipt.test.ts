import { describe, expect, test } from "vitest";
import {
  blanks,
  isUnreadable,
  receiptMoney,
  toDraft,
  totalsCheck,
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
