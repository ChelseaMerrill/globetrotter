import { describe, expect, test } from "vitest";
import {
  checkTravelerName,
  destinationZones,
  parseTripInput,
  readDestinationField,
  removalBlocker,
  tripLengthText,
  type TripInput,
} from "./trips";

const base: TripInput = {
  title: "Portugal with the Crew",
  destinations: ["Lisbon, Portugal", "Porto, Portugal"],
  dateMode: "dates",
  startDate: "2027-06-12",
  endDate: "2027-06-21",
  year: "",
  travelers: ["Alex", "Priya", "Jordan"],
  timeZone: "Europe/Lisbon",
};

describe("parseTripInput", () => {
  test("dated trip is filed under its start year", () => {
    const r = parseTripInput(base);
    expect(r).toEqual({
      ok: true,
      value: {
        title: "Portugal with the Crew",
        destinations: [{ name: "Lisbon, Portugal" }, { name: "Porto, Portugal" }],
        startDate: "2027-06-12",
        endDate: "2027-06-21",
        year: 2027,
        travelers: ["Alex", "Priya", "Jordan"],
        timeZone: "Europe/Lisbon",
      },
    });
  });

  test("undated trip is filed under the picked year", () => {
    const r = parseTripInput({
      ...base,
      dateMode: "undated",
      startDate: "2027-06-12",
      year: "2028",
    });
    expect(r.ok && r.value).toMatchObject({ startDate: null, endDate: null, year: 2028 });
  });

  test("a missing end date means a one-day trip", () => {
    const r = parseTripInput({ ...base, endDate: "" });
    expect(r.ok && r.value).toMatchObject({ startDate: "2027-06-12", endDate: "2027-06-12" });
  });

  test("tidies names: trims, drops blanks and repeats, never adds a second Me", () => {
    const r = parseTripInput({
      ...base,
      title: "  Lisbon  ",
      destinations: [" Lisbon ", "", "lisbon"],
      travelers: [" Alex ", "alex", "", "Me", "me", "Priya"],
    });
    expect(r.ok && r.value).toMatchObject({
      title: "Lisbon",
      destinations: [{ name: "Lisbon" }],
      travelers: ["Alex", "Priya"],
    });
  });

  test("keeps Places details for picked destinations, drops ones that don't fit", () => {
    const r = parseTripInput({
      ...base,
      destinations: [
        {
          googlePlaceId: "ChIJO_PkYRozGQ0R0DaQ5L3rAAQ",
          name: " Lisbon, Portugal ",
          country: "Portugal",
          lat: 38.72,
          lng: -9.14,
        },
        { name: "lisbon, portugal" },
        { googlePlaceId: "bad id!", name: "Porto", lat: 200, lng: -8.6 },
        "Sintra",
      ],
    });
    expect(r.ok && r.value.destinations).toEqual([
      {
        googlePlaceId: "ChIJO_PkYRozGQ0R0DaQ5L3rAAQ",
        name: "Lisbon, Portugal",
        country: "Portugal",
        lat: 38.72,
        lng: -9.14,
      },
      { name: "Porto" },
      { name: "Sintra" },
    ]);
  });

  test("keeps a destination's real time zone only", () => {
    const r = parseTripInput({
      ...base,
      destinations: [
        { name: "Tokyo, Japan", timeZone: "Asia/Tokyo" },
        { name: "Nowhere", timeZone: "Mars/Olympus" },
      ],
    });
    expect(r.ok && r.value.destinations).toEqual([
      { name: "Tokyo, Japan", timeZone: "Asia/Tokyo" },
      { name: "Nowhere" },
    ]);
  });

  test("reports every problem by field", () => {
    const r = parseTripInput({
      ...base,
      title: " ",
      startDate: "2027-06-21",
      endDate: "2027-06-12",
      timeZone: "Mars/Olympus",
    });
    expect(r).toEqual({
      ok: false,
      errors: {
        title: "Give the trip a name.",
        endDate: "The end date is before the start date.",
        timeZone: "Pick a time zone.",
      },
    });
  });

  test("dates and years must be real", () => {
    expect(parseTripInput({ ...base, startDate: "" })).toMatchObject({
      ok: false,
      errors: { startDate: "Pick a start date, or choose “No dates yet”." },
    });
    expect(parseTripInput({ ...base, startDate: "2027-02-30" })).toMatchObject({
      ok: false,
      errors: { startDate: "Pick a start date, or choose “No dates yet”." },
    });
    expect(parseTripInput({ ...base, dateMode: "undated", year: "27" })).toMatchObject({
      ok: false,
      errors: { year: "Pick a year." },
    });
  });

  test("limits sizes", () => {
    expect(parseTripInput({ ...base, title: "x".repeat(121) })).toMatchObject({
      ok: false,
      errors: { title: "Keep the name under 120 characters." },
    });
    const crowd = Array.from({ length: 20 }, (_, i) => `P${i}`);
    expect(parseTripInput({ ...base, travelers: crowd })).toMatchObject({
      ok: false,
      errors: { travelers: "Up to 15 travelers besides you." },
    });
  });
});

describe("tripLengthText", () => {
  test("counts days inclusively and names the year", () => {
    expect(tripLengthText("2027-06-12", "2027-06-21")).toBe("10 days · will be filed under 2027");
    expect(tripLengthText("2027-06-12", "2027-06-12")).toBe("1 day · will be filed under 2027");
    expect(tripLengthText("2027-12-30", "2028-01-02")).toBe("4 days · will be filed under 2027");
  });

  test("nothing to say without a valid range", () => {
    expect(tripLengthText("", "2027-06-21")).toBeNull();
    expect(tripLengthText("2027-06-21", "2027-06-12")).toBeNull();
  });
});

describe("checkTravelerName", () => {
  test("tidies and accepts a new name", () => {
    expect(checkTravelerName("  Ana   Maria ", ["Alex"])).toEqual({ ok: true, name: "Ana Maria" });
  });
  test("rejects blanks, Me, repeats in any case, and long names", () => {
    expect(checkTravelerName("  ", [])).toEqual({ ok: false, error: "Enter a name." });
    expect(checkTravelerName("me", [])).toMatchObject({ ok: false });
    expect(checkTravelerName("ALEX", ["Alex"])).toEqual({
      ok: false,
      error: "ALEX is already on this trip.",
    });
    expect(checkTravelerName("x".repeat(41), [])).toMatchObject({ ok: false });
  });
});

describe("removalBlocker", () => {
  test("free to remove without costs or payments", () => {
    expect(removalBlocker("Alex", undefined)).toBeNull();
    expect(removalBlocker("Alex", { costs: 0, payments: 0 })).toBeNull();
  });
  test("explains what keeps them on the trip", () => {
    expect(removalBlocker("Alex", { costs: 4, payments: 1 })).toBe(
      "Alex is on 4 costs and 1 payment. Take them off those first, so balances stay right.",
    );
    expect(removalBlocker("Jo", { costs: 1, payments: 0 })).toMatch(/^Jo is on 1 cost\./);
  });
});

describe("readDestinationField", () => {
  test("reads a picked destination's JSON, else the plain name", () => {
    expect(readDestinationField('{"name":"Tokyo, Japan","googlePlaceId":"x"}')).toEqual({
      name: "Tokyo, Japan",
      googlePlaceId: "x",
    });
    expect(readDestinationField("Lisbon")).toBe("Lisbon");
    expect(readDestinationField("{not json")).toBe("{not json");
    expect(readDestinationField('{"title":"no name"}')).toBe('{"title":"no name"}');
  });
});

describe("destinationZones", () => {
  test("lists each zone once, named by its cities, in trip order", () => {
    expect(
      destinationZones([
        { name: "Lisbon, Portugal", timeZone: "Europe/Lisbon" },
        { name: "Sintra" },
        { name: "Tokyo, Japan", timeZone: "Asia/Tokyo" },
        { name: "Porto, Portugal", timeZone: "Europe/Lisbon" },
      ]),
    ).toEqual([
      { zone: "Europe/Lisbon", label: "Lisbon, Porto" },
      { zone: "Asia/Tokyo", label: "Tokyo" },
    ]);
  });
});
