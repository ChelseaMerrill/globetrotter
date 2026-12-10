import { describe, expect, test } from "vitest";
import { parseCostInput, type CostInput } from "./costs";

const people = ["me", "alex", "priya", "jordan"];

const raw = (more: Partial<CostInput> = {}): CostInput => ({
  description: "Sintra day tour",
  date: "2027-06-15",
  category: "tours",
  currency: "EUR",
  amount: "260.00",
  paidBy: "alex",
  forIds: ["priya", "me", "alex"],
  method: "equal",
  exact: {},
  shares: {},
  itemId: "",
  ...more,
});

const errors = (more: Partial<CostInput>) => {
  const r = parseCostInput(raw(more), people);
  return r.ok ? {} : r.errors;
};

describe("parseCostInput", () => {
  test("equal: spare cents go to the first people, in trip order", () => {
    const r = parseCostInput(raw(), people);
    expect(r.ok && r.value).toMatchObject({
      description: "Sintra day tour",
      currency: "EUR",
      amount: 26000,
      paidBy: "alex",
      method: "equal",
      itemId: null,
      shares: [
        { travelerId: "me", amount: 8667 },
        { travelerId: "alex", amount: 8667 },
        { travelerId: "priya", amount: 8666 },
      ],
    });
  });

  test("exact: must add up to the total", () => {
    const exact = { me: "100", alex: "100.00", priya: "60" };
    const r = parseCostInput(raw({ method: "exact", exact }), people);
    expect(r.ok && r.value.shares.map((s) => s.amount)).toEqual([10000, 10000, 6000]);
    expect(errors({ method: "exact", exact: { me: "100" } }).split).toMatch(/less than/);
    expect(errors({ method: "exact", exact: { ...exact, me: "200" } }).split).toMatch(/more than/);
    expect(errors({ method: "exact", exact: { ...exact, me: "1.234" } }).split).toMatch(/numbers/);
  });

  test("shares: in proportion, counts kept", () => {
    const r = parseCostInput(
      raw({ method: "shares", shares: { me: "2", alex: "1", priya: "1" } }),
      people,
    );
    expect(r.ok && r.value.shares).toEqual([
      { travelerId: "me", amount: 13000, count: 2 },
      { travelerId: "alex", amount: 6500, count: 1 },
      { travelerId: "priya", amount: 6500, count: 1 },
    ]);
    expect(errors({ method: "shares", shares: { me: "0" } }).split).toMatch(/1 to 99/);
  });

  test("whole-unit currencies", () => {
    const r = parseCostInput(raw({ currency: "JPY", amount: "1000" }), people);
    expect(r.ok && r.value.shares.map((s) => s.amount)).toEqual([334, 333, 333]);
    expect(errors({ currency: "JPY", amount: "10.5" }).amount).toBeDefined();
  });

  test("required fields", () => {
    expect(errors({ description: " " }).description).toBeDefined();
    expect(errors({ amount: "0" }).amount).toBe("Enter the amount paid.");
    expect(errors({ currency: "XYZ" }).currency).toBeDefined();
    expect(errors({ paidBy: "stranger" }).paidBy).toBe("Pick who paid.");
    expect(errors({ forIds: ["stranger"] }).forIds).toBeDefined();
    expect(errors({ category: "fun" }).category).toBeDefined();
    expect(errors({ date: "2027-02-30" }).date).toBeDefined();
  });

  test("an item link must look like an id", () => {
    const id = "0f65630b-0e5f-41ee-bc48-d0d19bb5e1f8";
    const r = parseCostInput(raw({ itemId: id }), people);
    expect(r.ok && r.value.itemId).toBe(id);
    const bad = parseCostInput(raw({ itemId: "x" }), people);
    expect(bad.ok && bad.value.itemId).toBeNull();
  });
});
