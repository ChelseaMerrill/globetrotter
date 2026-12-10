import { describe, expect, test } from "vitest";
import { groupByMonth, yearSummary } from "./year";

const t = (id: string, startDate: string | null, endDate: string | null, spent = 0) => ({
  id,
  startDate,
  endDate,
  spent,
});

describe("yearSummary", () => {
  test("design sample: 2 trips · 10 days · $1,937 logged", () => {
    expect(
      yearSummary([t("pt", "2027-06-12", "2027-06-21", 193716), t("pat", null, null)]),
    ).toEqual({ trips: 2, days: 10, spent: 193716 });
  });

  test("one-day trips count one day; undated trips none", () => {
    expect(yearSummary([t("a", "2027-01-05", null), t("b", null, null)])).toEqual({
      trips: 2,
      days: 1,
      spent: 0,
    });
  });
});

describe("groupByMonth", () => {
  test("dated trips by start month, in date order; undated left out", () => {
    const groups = groupByMonth([
      t("oct", "2027-10-02", "2027-10-05"),
      t("jun2", "2027-06-20", "2027-07-02"),
      t("pat", null, null),
      t("jun1", "2027-06-12", "2027-06-21"),
    ]);
    expect(groups.map((g) => [g.month, g.trips.map((x) => x.id)])).toEqual([
      ["June", ["jun1", "jun2"]],
      ["October", ["oct"]],
    ]);
  });
});
