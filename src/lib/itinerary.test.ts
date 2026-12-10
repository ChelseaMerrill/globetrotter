import fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  addDays,
  bannerSpans,
  bannersOn,
  dayZones,
  eachDate,
  dayHours,
  hourRange,
  initialDay,
  isBanner,
  itemTimeText,
  segmentTimeText,
  segmentsOn,
  showZoneTag,
  weekOf,
  whenText,
  zoneAbbr,
  zoneCity,
  type CalendarItem,
} from "./itinerary";

let n = 0;
const item = (more: Partial<CalendarItem>): CalendarItem => ({
  id: `i${++n}`,
  title: "Thing",
  category: "sight",
  startDate: "2027-06-14",
  endDate: "2027-06-14",
  startTime: "10:00",
  endTime: "11:30",
  allDay: false,
  timeZone: "Europe/Lisbon",
  endTimeZone: null,
  where: null,
  status: null,
  ...more,
});

// The JFK → LIS overnight flight from the designs.
const flight = item({
  title: "TAP TP 210 · JFK → LIS",
  category: "transport",
  startDate: "2027-06-12",
  endDate: "2027-06-13",
  startTime: "19:40:00",
  endTime: "07:35:00",
  timeZone: "America/New_York",
  endTimeZone: "Europe/Lisbon",
});

describe("dates", () => {
  test("addDays and eachDate cross month ends", () => {
    expect(addDays("2027-06-30", 1)).toBe("2027-07-01");
    expect(eachDate("2027-12-30", "2028-01-02")).toEqual([
      "2027-12-30",
      "2027-12-31",
      "2028-01-01",
      "2028-01-02",
    ]);
  });
});

describe("overnight and cross-zone items", () => {
  test("a flight shows on the departure day until midnight, in New York time", () => {
    const [seg] = segmentsOn([flight], "2027-06-12");
    expect(seg).toMatchObject({ kind: "start", start: 19 * 60 + 40, end: 1440 });
    expect(seg.zone).toBe("America/New_York");
    expect(segmentTimeText(seg)).toBe("19:40 EDT →");
  });

  test("and on the arrival day from midnight to landing, in Lisbon time", () => {
    const [seg] = segmentsOn([flight], "2027-06-13");
    expect(seg).toMatchObject({ kind: "end", start: 0, end: 7 * 60 + 35 });
    expect(seg.zone).toBe("Europe/Lisbon");
    expect(segmentTimeText(seg)).toBe("→ 07:35 WEST");
  });

  test("and not on the days around it", () => {
    expect(segmentsOn([flight], "2027-06-11")).toEqual([]);
    expect(segmentsOn([flight], "2027-06-14")).toEqual([]);
  });

  test("its time line names both zones and the day change", () => {
    expect(itemTimeText(flight)).toBe("19:40 EDT → 07:35 WEST (+1)");
  });

  test("an overnight train in one zone spans its days", () => {
    const train = item({
      startDate: "2027-06-15",
      endDate: "2027-06-17",
      startTime: "22:00",
      endTime: "07:00",
    });
    expect(segmentsOn([train], "2027-06-15")[0]).toMatchObject({ kind: "start", start: 1320 });
    expect(segmentsOn([train], "2027-06-16")[0]).toMatchObject({
      kind: "middle",
      start: 0,
      end: 1440,
    });
    expect(segmentsOn([train], "2027-06-17")[0]).toMatchObject({ kind: "end", end: 420 });
    expect(itemTimeText(train)).toBe("22:00 – 07:00 (+2)");
  });

  test("ending at midnight doesn't add an empty block the next day", () => {
    const late = item({
      startDate: "2027-06-14",
      endDate: "2027-06-15",
      startTime: "21:00",
      endTime: "00:00",
    });
    expect(segmentsOn([late], "2027-06-14")[0]).toMatchObject({ kind: "whole", end: 1440 });
    expect(segmentsOn([late], "2027-06-15")).toEqual([]);
    const sameDay = item({ startTime: "22:00", endTime: "00:00" });
    expect(segmentsOn([sameDay], "2027-06-14")[0]).toMatchObject({ start: 1320, end: 1440 });
  });

  test("the day's zone follows the flight", () => {
    const dates = eachDate("2027-06-12", "2027-06-15");
    const zones = dayZones([flight, item({})], dates, "Europe/Lisbon");
    expect(zones).toEqual(["America/New_York", "Europe/Lisbon", "Europe/Lisbon", "Europe/Lisbon"]);
    // A later week still knows where the flight landed.
    const later = dayZones([flight], ["2027-06-19"], "America/New_York");
    expect(later).toEqual(["Europe/Lisbon"]);
  });

  test("a block in another zone than the day gets a tag", () => {
    const [seg] = segmentsOn([flight], "2027-06-12");
    expect(showZoneTag(seg, "America/New_York")).toBe(true);
    const [plain] = segmentsOn([item({})], "2027-06-14");
    expect(showZoneTag(plain, "Europe/Lisbon")).toBe(false);
    expect(showZoneTag(plain, "Europe/Madrid")).toBe(true);
  });
});

describe("blocks", () => {
  test("no end time: an hour", () => {
    const [seg] = segmentsOn([item({ endTime: null })], "2027-06-14");
    expect(seg).toMatchObject({ start: 600, end: 660 });
    expect(itemTimeText(item({ endTime: null }))).toBe("10:00");
  });

  test("tiny or backwards blocks stay visible", () => {
    const [a] = segmentsOn([item({ startTime: "10:00", endTime: "10:05" })], "2027-06-14");
    expect(a.end - a.start).toBe(30);
    const [b] = segmentsOn([item({ startTime: "23:50", endTime: "23:55" })], "2027-06-14");
    expect(b).toMatchObject({ start: 1410, end: 1440 });
    const [c] = segmentsOn([item({ startTime: "15:00", endTime: "14:00" })], "2027-06-14");
    expect(c).toMatchObject({ start: 900, end: 930 });
  });

  test("overlapping items sit side by side; later ones reuse free lanes", () => {
    const segs = segmentsOn(
      [
        item({ title: "A", startTime: "09:00", endTime: "12:00" }),
        item({ title: "B", startTime: "10:00", endTime: "11:00" }),
        item({ title: "C", startTime: "11:00", endTime: "13:00" }),
        item({ title: "D", startTime: "15:00", endTime: "16:00" }),
      ],
      "2027-06-14",
    );
    const by = Object.fromEntries(segs.map((s) => [s.item.title, s]));
    expect(by.A).toMatchObject({ lane: 0, lanes: 2 });
    expect(by.B).toMatchObject({ lane: 1, lanes: 2 });
    expect(by.C).toMatchObject({ lane: 1, lanes: 2 });
    expect(by.D).toMatchObject({ lane: 0, lanes: 1 });
  });

  test("lanes never overlap (property)", () => {
    const time = fc
      .integer({ min: 0, max: 47 })
      .map((h) => `${String(Math.floor(h / 2)).padStart(2, "0")}:${h % 2 ? "30" : "00"}`);
    fc.assert(
      fc.property(fc.array(fc.tuple(time, time), { maxLength: 12 }), (pairs) => {
        const segs = segmentsOn(
          pairs.map(([s, e]) => item({ startTime: s, endTime: e })),
          "2027-06-14",
        );
        for (const a of segs) {
          expect(a.lane).toBeLessThan(a.lanes);
          for (const b of segs) {
            if (a === b || a.lane !== b.lane) continue;
            expect(a.end <= b.start || b.end <= a.start).toBe(true);
          }
        }
      }),
    );
  });

  test("a phone day starts shortly before its first block", () => {
    expect(dayHours(segmentsOn([flight], "2027-06-12"))).toEqual([16, 24]);
    expect(dayHours(segmentsOn([item({})], "2027-06-14"))).toEqual([8, 16]);
    expect(dayHours(segmentsOn([flight], "2027-06-13"))).toEqual([0, 8]);
    expect(dayHours([])).toEqual([8, 20]);
  });

  test("hour range widens to fit", () => {
    const segs = segmentsOn([flight], "2027-06-12");
    expect(hourRange(segs, 8, 20)).toEqual([8, 24]);
    expect(hourRange(segmentsOn([flight], "2027-06-13"), 8, 20)).toEqual([0, 20]);
    expect(hourRange([], 8, 20)).toEqual([8, 20]);
  });
});

describe("banners", () => {
  const stay = item({
    title: "Lisbon apartment",
    category: "lodging",
    startDate: "2027-06-13",
    endDate: "2027-06-17",
    startTime: "15:00",
    endTime: "11:00",
  });

  test("stays, all-day items and untimed items are banners", () => {
    expect(isBanner(stay)).toBe(true);
    expect(isBanner(item({ allDay: true }))).toBe(true);
    expect(isBanner(item({ startTime: null }))).toBe(true);
    expect(isBanner(flight)).toBe(false);
    expect(segmentsOn([stay], "2027-06-14")).toEqual([]);
  });

  test("a stay counts nights, then check-out", () => {
    expect(bannersOn([stay], "2027-06-14")[0].label).toBe("Jun 13–17 · night 2 of 4");
    expect(bannersOn([stay], "2027-06-17")[0].label).toBe("Jun 13–17 · check-out");
    expect(bannersOn([stay], "2027-06-18")).toEqual([]);
  });

  test("other multi-day items count days", () => {
    const fest = item({ allDay: true, startDate: "2027-06-30", endDate: "2027-07-02" });
    expect(bannersOn([fest], "2027-07-01")[0].label).toBe("Jun 30 – Jul 2 · day 2 of 3");
  });

  test("week banners span their days, clipped and stacked", () => {
    const week = eachDate("2027-06-12", "2027-06-18");
    const spans = bannerSpans(
      [stay, item({ allDay: true, startDate: "2027-06-16", endDate: "2027-06-20", title: "Fest" })],
      week,
    );
    expect(spans[0]).toMatchObject({ from: 1, span: 5, row: 0, label: "Jun 13–17 · 4 nights" });
    expect(spans[1]).toMatchObject({ from: 4, span: 3, row: 1, label: "Jun 16–20 · 5 days" });
    const next = bannerSpans([stay], eachDate("2027-06-19", "2027-06-21"));
    expect(next).toEqual([]);
  });
});

describe("zones and navigation", () => {
  test("zone names", () => {
    expect(zoneAbbr("America/New_York", "2027-06-12")).toBe("EDT");
    expect(zoneAbbr("America/New_York", "2027-01-12")).toBe("EST");
    expect(zoneAbbr("Europe/Lisbon", "2027-06-12")).toBe("WEST");
    expect(zoneAbbr("Asia/Tokyo", "2027-06-12")).toBe("GMT+9");
    expect(zoneCity("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
  });

  test("opens on today during the trip, else the first day", () => {
    const dates = eachDate("2027-06-12", "2027-06-21");
    expect(initialDay(dates, "2027-06-14")).toBe("2027-06-14");
    expect(initialDay(dates, "2026-12-10")).toBe("2027-06-12");
    expect(initialDay(dates, "2027-06-14", "2027-06-20")).toBe("2027-06-20");
    expect(initialDay(dates, "2027-06-14", "2030-01-01")).toBe("2027-06-14");
  });

  test("weeks are 7-day chunks from the first day", () => {
    const dates = eachDate("2027-06-12", "2027-06-21");
    expect(weekOf(dates, "2027-06-14")).toEqual(eachDate("2027-06-12", "2027-06-18"));
    expect(weekOf(dates, "2027-06-20")).toEqual(eachDate("2027-06-19", "2027-06-21"));
  });

  test("a 3-week trip", () => {
    const dates = eachDate("2027-08-01", "2027-08-21");
    expect(dates).toHaveLength(21);
    expect(weekOf(dates, "2027-08-21")[0]).toBe("2027-08-15");
  });
});

describe("whenText", () => {
  test("one day, in the zone's city", () => {
    expect(
      whenText(
        item({
          startDate: "2027-06-15",
          endDate: "2027-06-15",
          startTime: "09:00",
          endTime: "17:00",
        }),
      ),
    ).toBe("Tue, Jun 15 · 09:00 – 17:00 · Lisbon time");
  });
  test("a flight across zones and days", () => {
    expect(whenText(flight)).toBe("Sat, Jun 12 · 19:40 EDT → Sun, Jun 13 · 07:35 WEST");
  });
  test("all day, and a stay with check-in times", () => {
    expect(whenText(item({ allDay: true, startDate: "2027-06-13", endDate: "2027-06-17" }))).toBe(
      "Sun, Jun 13 – Thu, Jun 17 · All day",
    );
    const stay = item({
      category: "lodging",
      startDate: "2027-06-13",
      endDate: "2027-06-17",
      startTime: "15:00",
      endTime: "11:00",
    });
    expect(whenText(stay)).toBe("Sun, Jun 13 · 15:00 → Thu, Jun 17 · 11:00");
  });
});
