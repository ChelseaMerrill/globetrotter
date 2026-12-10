import { describe, expect, test } from "vitest";
import { arrangeTrips, placeParts, todayIn, travelStats, tripStatus, type HomeTrip } from "./home";

const trip = (
  id: string,
  startDate: string | null,
  endDate: string | null,
  more: Partial<HomeTrip> = {},
): HomeTrip => ({
  id,
  startDate,
  endDate,
  year: Number((startDate ?? "2027").slice(0, 4)),
  timeZone: "UTC",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  destinations: [],
  spent: 0,
  ...more,
});

describe("tripStatus", () => {
  const today = "2026-12-09";
  test("upcoming counts down", () => {
    expect(tripStatus(trip("a", "2026-12-22", "2026-12-27"), today)).toEqual({
      status: "upcoming",
      label: "In 13 days",
    });
    expect(tripStatus(trip("a", "2026-12-10", "2026-12-12"), today).label).toBe("Tomorrow");
    expect(tripStatus(trip("a", "2094-06-12", "2094-06-21"), today).label).toBe("In 24,656 days");
  });

  test("in progress shows the day", () => {
    expect(tripStatus(trip("a", "2026-12-09", "2026-12-12"), today)).toEqual({
      status: "now",
      label: "Day 1 of 4",
      day: 1,
    });
    expect(tripStatus(trip("a", "2026-12-05", "2026-12-09"), today)).toMatchObject({
      status: "now",
      label: "Day 5 of 5",
    });
  });

  test("past and someday", () => {
    expect(tripStatus(trip("a", "2026-06-06", "2026-06-16"), today)).toEqual({
      status: "past",
      label: "Past",
    });
    expect(tripStatus(trip("a", null, null), today)).toEqual({
      status: "someday",
      label: "Someday",
    });
  });
});

describe("todayIn", () => {
  test("uses the trip's own time zone", () => {
    const now = new Date("2026-12-09T23:30:00Z"); // Lisbon is UTC+0 in winter; Tokyo is past midnight
    expect(todayIn("Europe/Lisbon", now)).toBe("2026-12-09");
    expect(todayIn("Asia/Tokyo", now)).toBe("2026-12-10");
    expect(todayIn("America/Los_Angeles", now)).toBe("2026-12-09");
  });
});

describe("arrangeTrips", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  test("in progress first, then upcoming by date; someday; past newest first", () => {
    const trips = [
      trip("iceland", "2026-06-06", "2026-06-16"),
      trip("portugal", "2027-06-12", "2027-06-21"),
      trip("patagonia", null, null, { year: 2027 }),
      trip("vermont", "2026-12-22", "2026-12-27"),
      trip("now", "2026-12-08", "2026-12-11"),
      trip("kyoto", "2025-03-28", "2025-04-06"),
      trip("old-someday", null, null, { year: 2026 }),
    ];
    const r = arrangeTrips(trips, now);
    expect(r.comingUp.map((t) => t.id)).toEqual(["now", "vermont", "portugal"]);
    expect(r.someday.map((t) => t.id)).toEqual(["old-someday", "patagonia"]);
    expect(r.past.map((t) => t.id)).toEqual(["iceland", "kyoto"]);
  });

  test("a trip that has just ended in its own zone is past", () => {
    const tokyoNow = new Date("2026-12-09T16:00:00Z"); // Dec 10 01:00 in Tokyo
    const r = arrangeTrips(
      [trip("t", "2026-12-05", "2026-12-09", { timeZone: "Asia/Tokyo" })],
      tokyoNow,
    );
    expect(r.past.map((t) => t.status.status)).toEqual(["past"]);
  });
});

describe("placeParts", () => {
  test("reads city and country from names until Places supplies them", () => {
    expect(placeParts({ name: "Lisbon, Portugal" })).toEqual({
      city: "Lisbon",
      country: "Portugal",
    });
    expect(placeParts({ name: "Stowe, Vermont, USA" })).toEqual({ city: "Stowe", country: "USA" });
    expect(placeParts({ name: "Lisbon" })).toEqual({ city: "Lisbon", country: null });
    expect(placeParts({ name: "Kyoto", country: "Japan" })).toEqual({
      city: "Kyoto",
      country: "Japan",
    });
    expect(placeParts({ name: "Japan", country: "Japan" })).toEqual({
      city: null,
      country: "Japan",
    });
  });
});

describe("travelStats", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  test("design sample: 7 trips; countries, days and spent from trips already taken", () => {
    const trips = [
      trip("kyoto", "2025-03-28", "2025-04-06", {
        destinations: [{ name: "Kyoto, Japan" }],
        spent: 400000,
      }),
      trip("mtl", "2025-08-29", "2025-09-01", {
        destinations: [{ name: "Montréal, Canada" }],
        spent: 150000,
      }),
      trip("cdmx", "2026-02-14", "2026-02-21", {
        destinations: [{ name: "Mexico City, Mexico" }],
        spent: 300000,
      }),
      trip("ice", "2026-06-06", "2026-06-16", {
        destinations: [{ name: "Reykjavík, Iceland" }, { name: "Vík, Iceland" }],
        spent: 640000,
      }),
      trip("vt", "2026-12-22", "2026-12-27", {
        destinations: [{ name: "Stowe, USA" }],
        spent: 90000,
      }),
      trip("pt", "2027-06-12", "2027-06-21", {
        destinations: [{ name: "Lisbon, Portugal" }],
        spent: 193716,
      }),
      trip("pat", null, null, { year: 2027, destinations: [{ name: "Patagonia" }] }),
    ];
    expect(travelStats(trips, now)).toEqual({
      trips: 7,
      countries: 4,
      cities: 5,
      days: 33,
      spent: 1490000,
      perYear: [
        { year: 2025, trips: 2 },
        { year: 2026, trips: 3 },
        { year: 2027, trips: 2 },
      ],
    });
  });

  test("an in-progress trip counts the days so far", () => {
    const s = travelStats([trip("now", "2026-12-07", "2026-12-12")], now);
    expect(s.days).toBe(3);
  });
});
