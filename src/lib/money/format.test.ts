import { describe, expect, test } from "vitest";
import { formatMoney, formatMoneyCompact, parseMoney } from "./format";

describe("formatMoney", () => {
  test("formats minor units in the currency's own style", () => {
    expect(formatMoney(20333, "USD")).toBe("$203.33");
    expect(formatMoney(18740, "EUR")).toBe("€187.40");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
    expect(formatMoney(-21786, "USD")).toBe("-$217.86");
  });

  test("whole units for headers", () => {
    expect(formatMoney(193716, "USD", { whole: true })).toBe("$1,937");
  });

  test("can show the sign for balances", () => {
    expect(formatMoney(73842, "USD", { signed: true })).toBe("+$738.42");
    expect(formatMoney(-23310, "USD", { signed: true })).toBe("−$233.10");
    expect(formatMoney(0, "USD", { signed: true })).toBe("$0.00");
  });
});

describe("parseMoney", () => {
  test("reads typed amounts into minor units", () => {
    expect(parseMoney("187.40", "EUR")).toBe(18740);
    expect(parseMoney("1,240", "EUR")).toBe(124000);
    expect(parseMoney(" 98 ", "EUR")).toBe(9800);
    expect(parseMoney("0.5", "USD")).toBe(50);
    expect(parseMoney("1500", "JPY")).toBe(1500);
  });

  test("rejects what can't be an amount", () => {
    for (const v of ["", "abc", "1.234", "-5", "1.2.3", "15.5"]) {
      const currency = v === "15.5" ? "JPY" : "USD";
      expect(parseMoney(v, currency)).toBeNull();
    }
  });
});

describe("formatMoneyCompact", () => {
  test("short totals", () => {
    expect(formatMoneyCompact(1490000, "USD")).toBe("$14.9K");
    expect(formatMoneyCompact(98000, "USD")).toBe("$980");
    expect(formatMoneyCompact(0, "EUR")).toBe("€0");
  });
});
