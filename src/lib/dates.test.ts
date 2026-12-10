import { describe, expect, test } from "vitest";
import { formatTripDates } from "./dates";

describe("formatTripDates", () => {
  test("ranges, single days and undated trips", () => {
    expect(formatTripDates("2027-06-12", "2027-06-21")).toBe("Jun 12 – 21, 2027");
    expect(formatTripDates("2027-12-30", "2028-01-02")).toBe("Dec 30, 2027 – Jan 2, 2028");
    expect(formatTripDates("2027-06-12", "2027-06-12")).toBe("Jun 12, 2027");
    expect(formatTripDates(null, null)).toBe("No dates yet");
  });
});
