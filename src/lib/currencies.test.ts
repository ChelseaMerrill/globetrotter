import { describe, expect, test } from "vitest";
import { currencyInfo, currencyOptions, isCurrencyCode } from "./currencies";

describe("currencies", () => {
  test("knows names and symbols", () => {
    expect(currencyInfo("USD")).toEqual({ code: "USD", name: "US Dollar", symbol: "$" });
    expect(currencyInfo("EUR").symbol).toBe("€");
    expect(currencyInfo("JPY").name).toBe("Japanese Yen");
  });

  test("only accepts supported codes", () => {
    expect(isCurrencyCode("GBP")).toBe(true);
    for (const v of ["gbp", "XYZ", "BGN", "", undefined, 1]) expect(isCurrencyCode(v)).toBe(false);
  });

  test("options are sorted by name and complete", () => {
    const opts = currencyOptions();
    expect(opts).toHaveLength(30);
    expect(opts.map((o) => o.name)).toEqual(
      [...opts.map((o) => o.name)].sort((a, b) => a.localeCompare(b)),
    );
  });
});
