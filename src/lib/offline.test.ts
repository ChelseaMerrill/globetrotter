import { describe, expect, test } from "vitest";
import {
  OFFLINE_TRIP_LIMIT,
  offlineTrips,
  offlineUrls,
  savedAgo,
  tripPages,
  type OfflineTrip,
} from "./offline";

const now = new Date("2026-12-11T12:00:00Z");
const trip = (id: string, startDate: string | null, endDate: string | null, more = {}) =>
  ({
    id,
    year: Number((startDate ?? "2027").slice(0, 4)),
    startDate,
    endDate,
    timeZone: "UTC",
    coverBlob: null,
    ...more,
  }) satisfies OfflineTrip;

describe("offlineTrips", () => {
  test("keeps in-progress and upcoming trips, soonest first", () => {
    const trips = [
      trip("later", "2027-06-12", "2027-06-21"),
      trip("past", "2026-06-12", "2026-06-21"),
      trip("someday", null, null),
      trip("now", "2026-12-08", "2026-12-14"),
      trip("soon", "2026-12-20", "2026-12-27"),
    ];
    expect(offlineTrips(trips, now).map((t) => t.id)).toEqual(["now", "soon", "later"]);
  });

  test("a trip that ended yesterday in its own zone is past", () => {
    const trips = [trip("ended", "2026-12-01", "2026-12-10", { timeZone: "Pacific/Kiritimati" })];
    expect(offlineTrips(trips, now)).toEqual([]);
    const today = [trip("today", "2026-12-01", "2026-12-11", { timeZone: "America/Los_Angeles" })];
    expect(offlineTrips(today, now)).toHaveLength(1);
  });

  test(`keeps at most ${OFFLINE_TRIP_LIMIT}`, () => {
    const many = Array.from({ length: 14 }, (_, i) =>
      trip(`t${String(i).padStart(2, "0")}`, `2027-01-${String(i + 10)}`, "2027-02-01"),
    );
    const kept = offlineTrips(many, now);
    expect(kept).toHaveLength(OFFLINE_TRIP_LIMIT);
    expect(kept[0].id).toBe("t00");
  });
});

describe("offlineUrls", () => {
  test("home, years, each trip's sections and its files, as the pages link to them", () => {
    const trips = [
      trip("a", "2026-12-20", "2026-12-27", { coverBlob: "trips/a/cover-x1.jpg" }),
      trip("b", "2027-06-12", "2027-06-21"),
    ];
    const urls = offlineUrls({
      trips,
      attachments: [
        {
          tripId: "a",
          pathname: "trips/a/attachments/ticket-x2.pdf",
          fileName: "Train ticket.pdf",
        },
        { tripId: "z", pathname: "trips/z/attachments/other.pdf", fileName: "Other.pdf" },
      ],
      receipts: [{ tripId: "b", pathname: "trips/b/receipts/receipt-x3.jpg" }],
      ideas: [
        { tripId: "b", id: "i1" },
        { tripId: "z", id: "i2" },
      ],
    });
    expect(urls).toEqual([
      "/",
      "/year/2026",
      "/year/2027",
      ...tripPages("a"),
      "/files/trips/a/cover-x1.jpg",
      ...tripPages("b"),
      "/files/trips/a/attachments/ticket-x2.pdf?name=Train%20ticket.pdf",
      "/files/trips/b/receipts/receipt-x3.jpg",
      "/trips/b/ideas/i1",
    ]);
  });

  test("with nothing coming up, only home", () => {
    expect(offlineUrls({ trips: [], attachments: [], receipts: [] })).toEqual(["/"]);
  });

  test("trip pages cover itinerary, ideas, costs, balances and map", () => {
    expect(tripPages("a")).toEqual([
      "/trips/a",
      "/trips/a/ideas",
      "/trips/a/costs",
      "/trips/a/costs/balances",
      "/trips/a/map",
    ]);
  });
});

test("saved ago", () => {
  const at = new Date("2027-06-14T09:00:00").getTime();
  const later = (min: number) => at + min * 60_000;
  expect(savedAgo(at, later(0.5))).toBe("saved just now");
  expect(savedAgo(at, later(2))).toBe("saved 2 min ago");
  expect(savedAgo(at, later(59))).toBe("saved 59 min ago");
  expect(savedAgo(at, later(185))).toBe("saved 3 h ago");
  expect(savedAgo(at, later(60 * 30))).toBe("saved Jun 14");
  expect(savedAgo(at, at - 5000)).toBe("saved just now");
});
