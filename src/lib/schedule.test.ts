import { describe, expect, test } from "vitest";
import type { CalendarItem } from "./itinerary";
import { clashes, openCheck, openRanges, scheduleDays } from "./schedule";

const week = [
  "Monday: 9:30 AM – 7:00 PM",
  "Tuesday: Closed",
  "Wednesday: 9:30 – 11:00 AM, 2:00 – 7:00 PM",
  "Thursday: 12:00 PM – 2:00 AM",
  "Friday: Open 24 hours",
  "Saturday: 10:00 – 18:00",
  "Sunday: ??",
];

describe("openRanges", () => {
  test("reads Google's weekday lines", () => {
    expect(openRanges(week[0])).toEqual([[570, 1140]]);
    expect(openRanges(week[1])).toBe("closed");
    expect(openRanges(week[2])).toEqual([
      [570, 660],
      [840, 1140],
    ]);
    expect(openRanges(week[3])).toEqual([[720, 1440]]);
    expect(openRanges(week[4])).toEqual([[0, 1440]]);
    expect(openRanges(week[5])).toEqual([[600, 1080]]);
    expect(openRanges(week[6])).toBeNull();
    expect(openRanges("Monday: 9:30 AM – 7:00 PM")).toEqual([[570, 1140]]);
  });
});

describe("openCheck", () => {
  // 2027-06-14 is a Monday.
  test("open, outside, closed or unknown", () => {
    expect(openCheck(week, "2027-06-14", "09:30", "10:30")).toEqual({
      state: "open",
      text: "09:30–19:00",
    });
    expect(openCheck(week, "2027-06-14", "18:30", "19:30")).toEqual({
      state: "outside",
      text: "09:30–19:00",
    });
    expect(openCheck(week, "2027-06-15", "10:00", "11:00")).toEqual({ state: "closed" });
    expect(openCheck(week, "2027-06-16", "12:00", "13:00")?.state).toBe("outside");
    expect(openCheck(week, "2027-06-17", "23:00", "00:00")).toEqual({
      state: "open",
      text: "12:00–24:00",
    });
    expect(openCheck(week, "2027-06-20", "10:00", "11:00")).toBeNull();
    expect(openCheck(null, "2027-06-14", "10:00", "11:00")).toBeNull();
  });
});

const item = (over: Partial<CalendarItem>): CalendarItem => ({
  id: over.title ?? "x",
  title: "x",
  category: "sight",
  startDate: "2027-06-14",
  endDate: "2027-06-14",
  startTime: null,
  endTime: null,
  allDay: false,
  timeZone: "Europe/Lisbon",
  endTimeZone: null,
  where: null,
  status: null,
  ...over,
});

test("clashes ignore all-day items and touching blocks", () => {
  const items = [
    item({ title: "Tram 28", startTime: "09:00", endTime: "10:00" }),
    item({ title: "Lunch", startTime: "12:00", endTime: "13:00" }),
    item({ title: "Pastéis", allDay: true }),
    item({
      title: "Other day",
      startDate: "2027-06-15",
      endDate: "2027-06-15",
      startTime: "09:30",
    }),
  ];
  expect(clashes(items, "2027-06-14", "09:30", "10:30").map((i) => i.title)).toEqual(["Tram 28"]);
  expect(clashes(items, "2027-06-14", "10:00", "12:00")).toEqual([]);
  expect(clashes(items, "2027-06-14", "11:30", "").map((i) => i.title)).toEqual(["Lunch"]);
});

test("schedule days: zone and the town you're staying in", () => {
  const items = [
    item({
      title: "Lisbon flat",
      category: "lodging",
      startDate: "2027-06-12",
      endDate: "2027-06-15",
      allDay: true,
      where: "R. da Rosa 1, 1200-385 Lisboa, Portugal",
    }),
    item({
      title: "Porto hotel",
      category: "lodging",
      startDate: "2027-06-15",
      endDate: "2027-06-17",
      allDay: true,
      where: "R. das Flores 2, 4050-262 Porto, Portugal",
    }),
  ];
  const days = scheduleDays(items, "2027-06-12", "2027-06-18", "Europe/Lisbon");
  expect(days.map((d) => d.city)).toEqual([
    "Lisboa",
    "Lisboa",
    "Lisboa",
    "Porto",
    "Porto",
    "Porto",
    null,
  ]);
  expect(days.every((d) => d.zone === "Europe/Lisbon")).toBe(true);
});
