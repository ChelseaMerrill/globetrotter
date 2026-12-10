import { describe, expect, test } from "vitest";
import { formatTripDates, formatTripDatesLong, tripDays } from "./dates";

describe("formatTripDates", () => {
  test("ranges, single days and undated trips", () => {
    expect(formatTripDates("2027-06-12", "2027-06-21")).toBe("Jun 12 – 21, 2027");
    expect(formatTripDates("2027-12-30", "2028-01-02")).toBe("Dec 30, 2027 – Jan 2, 2028");
    expect(formatTripDates("2027-06-12", "2027-06-12")).toBe("Jun 12, 2027");
    expect(formatTripDates(null, null)).toBe("No dates yet");
  });
});

describe("formatTripDatesLong", () => {
  test("weekdays and length, as in the laptop header", () => {
    expect(formatTripDatesLong("2027-06-12", "2027-06-21")).toBe(
      "Sat, Jun 12 – Mon, Jun 21, 2027 · 10 days",
    );
    expect(formatTripDatesLong("2027-12-30", "2028-01-02")).toBe(
      "Thu, Dec 30, 2027 – Sun, Jan 2, 2028 · 4 days",
    );
    expect(formatTripDatesLong("2027-06-12", null)).toBe("Sat, Jun 12, 2027 · 1 day");
    expect(formatTripDatesLong(null, null)).toBe("No dates yet");
    expect(tripDays("2027-02-27", "2027-03-01")).toBe(3);
  });
});
