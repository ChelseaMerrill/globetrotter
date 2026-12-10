import { describe, expect, test } from "vitest";
import { navYears, parseYear } from "./years";

describe("navYears", () => {
  test("first use shows just the current year", () => {
    expect(navYears([], [], 2026)).toEqual([2026]);
  });

  test("merges trip years, added years and the current year in order", () => {
    expect(navYears([2027, 2025, 2027], [2029], 2026)).toEqual([2025, 2026, 2027, 2029]);
  });

  test("drops nonsense years", () => {
    expect(navYears([0, 1066, 2025], [99999], 2026)).toEqual([2025, 2026]);
  });
});

describe("parseYear", () => {
  test("accepts four-digit years in range", () => {
    expect(parseYear("2027")).toBe(2027);
    expect(parseYear(" 2027 ")).toBe(2027);
  });

  test("rejects anything else", () => {
    for (const v of ["", "27", "abc", "2027a", "1800", "2300", undefined, 2027]) {
      expect(parseYear(v)).toBeNull();
    }
  });
});
