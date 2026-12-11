import { describe, expect, test } from "vitest";
import {
  categoryLabel,
  groupByDate,
  perPerson,
  summarize,
  view,
  type TableCost,
} from "./cost-table";

const cost = (id: string, more: Partial<TableCost>): TableCost => ({
  id,
  description: id,
  date: "2027-06-15",
  category: "food",
  amount: 1000,
  paidBy: "me",
  method: "equal",
  receiptUrl: null,
  shares: [
    { travelerId: "me", amount: 500 },
    { travelerId: "alex", amount: 500 },
  ],
  ...more,
});

const costs = [
  cost("Train to Porto", {
    date: "2027-06-17",
    category: "transportation",
    amount: 10633,
    paidBy: "jordan",
    shares: [
      { travelerId: "me", amount: 2659 },
      { travelerId: "alex", amount: 2658 },
      { travelerId: "priya", amount: 2658 },
      { travelerId: "jordan", amount: 2658 },
    ],
  }),
  cost("Pastéis de Belém", { date: "2027-06-15", amount: 1562 }),
  cost("Lisbon apartment", {
    date: "2027-06-13",
    category: "accommodations",
    amount: 134540,
    method: "shares",
    shares: [
      { travelerId: "me", amount: 67270 },
      { travelerId: "alex", amount: 67270 },
    ],
  }),
  cost("Dinner", { date: "2027-06-15", amount: 20333, method: "itemized", paidBy: "priya" }),
];
const people = ["me", "alex", "priya", "jordan"];

describe("summarize", () => {
  test("total, categories largest first, and everyone's share", () => {
    const s = summarize(costs, people);
    expect(s.total).toBe(10633 + 1562 + 134540 + 20333);
    expect(s.count).toBe(4);
    expect(s.categories.map((c) => c.category)).toEqual([
      "accommodations",
      "food",
      "transportation",
    ]);
    expect(s.categories.reduce((a, c) => a + c.percent, 0)).toBeCloseTo(100);
    expect(s.perPerson).toEqual([
      { travelerId: "me", amount: 2659 + 500 + 67270 + 500 },
      { travelerId: "alex", amount: 2658 + 500 + 67270 + 500 },
      { travelerId: "priya", amount: 2658 },
      { travelerId: "jordan", amount: 2658 },
    ]);
    expect(categoryLabel(s.categories)).toBe("Accommodations 81%, Food 13%, Transportation 6%");
  });

  test("no costs", () => {
    expect(summarize([], ["me"])).toEqual({
      total: 0,
      count: 0,
      categories: [],
      perPerson: [{ travelerId: "me", amount: 0 }],
    });
  });
});

describe("view", () => {
  const names = (list: TableCost[]) => list.map((c) => c.id);
  test("sorts; same-day costs keep their saved order", () => {
    expect(names(view(costs, {}, "newest"))).toEqual([
      "Train to Porto",
      "Pastéis de Belém",
      "Dinner",
      "Lisbon apartment",
    ]);
    expect(names(view(costs, {}, "oldest"))[0]).toBe("Lisbon apartment");
    expect(names(view(costs, {}, "largest"))).toEqual([
      "Lisbon apartment",
      "Dinner",
      "Train to Porto",
      "Pastéis de Belém",
    ]);
  });

  test("filters by category, by person (paid or shared), and by text", () => {
    expect(names(view(costs, { category: "food" }, "newest"))).toEqual([
      "Pastéis de Belém",
      "Dinner",
    ]);
    expect(names(view(costs, { person: "jordan" }, "newest"))).toEqual(["Train to Porto"]);
    expect(names(view(costs, { person: "priya" }, "newest"))).toEqual(["Train to Porto", "Dinner"]);
    expect(names(view(costs, { query: "PASTEIS" }, "newest"))).toEqual(["Pastéis de Belém"]);
  });
});

test("perPerson", () => {
  expect(perPerson(costs[0])).toBe(2658);
  expect(perPerson(costs[2])).toBe("varies");
  expect(perPerson(costs[3])).toBe("itemized");
});

test("groupByDate", () => {
  const g = groupByDate(view(costs, {}, "newest"));
  expect(g.map((d) => [d.date, d.costs.length, d.total])).toEqual([
    ["2027-06-17", 1, 10633],
    ["2027-06-15", 2, 21895],
    ["2027-06-13", 1, 134540],
  ]);
});
