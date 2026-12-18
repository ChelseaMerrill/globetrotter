import { describe, expect, test } from "vitest";
import {
  directionsUrl,
  priceLabel,
  priceLevelNumber,
  shortArea,
  siteLabel,
  suggestCategory,
  todaysHours,
  tripCoverUrl,
} from "./places";

describe("suggestCategory", () => {
  test("from the primary type, then the others", () => {
    expect(suggestCategory(["food_court", "restaurant", "point_of_interest"], "food_court")).toBe(
      "food",
    );
    expect(suggestCategory(["seafood_restaurant", "establishment"])).toBe("food");
    expect(suggestCategory(["point_of_interest", "museum"], null)).toBe("sight");
    expect(suggestCategory(["tourist_attraction"], "castle")).toBe("sight");
    expect(suggestCategory(["winery", "tourist_attraction"], "winery")).toBe("activity");
    expect(suggestCategory(["lodging", "restaurant"], "hotel")).toBe("lodging");
    expect(suggestCategory(["train_station"])).toBe("transport");
    expect(suggestCategory(["tour_agency"])).toBe("tour");
    expect(suggestCategory(["point_of_interest", "establishment"])).toBe("other");
  });
});

test("price levels", () => {
  expect(priceLevelNumber("PRICE_LEVEL_MODERATE")).toBe(2);
  expect(priceLevelNumber("PRICE_LEVEL_UNSPECIFIED")).toBeNull();
  expect(priceLevelNumber(undefined)).toBeNull();
  expect(priceLabel(2)).toBe("Moderate");
  expect(priceLabel(null)).toBeNull();
});

test("site label and directions", () => {
  expect(siteLabel("https://www.timeoutmarket.com/lisboa/")).toBe("timeoutmarket.com");
  expect(siteLabel("not a url")).toBe("not a url");
  expect(directionsUrl({ name: "Time Out Market Lisboa", googlePlaceId: "abc" })).toBe(
    "https://www.google.com/maps/dir/?api=1&destination=Time+Out+Market+Lisboa&destination_place_id=abc",
  );
});

test("today's hours in the place's time zone", () => {
  const hours = ["Monday: 10:00 AM – 12:00 AM", "Tuesday: Closed", "Sunday: 9:00 AM – 5:00 PM"];
  // 23:30 UTC on Sunday is already Monday in Tokyo.
  const sundayNight = new Date("2027-06-13T23:30:00Z");
  expect(todaysHours(hours, "Europe/Lisbon", sundayNight)).toBe("Today: 10:00 AM – 12:00 AM");
  expect(todaysHours(hours, "America/New_York", sundayNight)).toBe("Today: 9:00 AM – 5:00 PM");
  expect(todaysHours(hours, null, new Date("2027-06-15T12:00:00Z"))).toBe("Today: Closed");
  expect(todaysHours(null, "UTC", sundayNight)).toBeNull();
});

test("short area", () => {
  expect(shortArea("Av. 24 de Julho 49, 1200-479 Lisboa, Portugal")).toBe("Lisboa");
  expect(shortArea("R. das Carmelitas 144, 4050-161 Porto, Portugal")).toBe("Porto");
  expect(shortArea("1600 Amphitheatre Pkwy, Mountain View, CA 94043, USA")).toBe("Mountain View");
  expect(shortArea("Sintra")).toBe("Sintra");
  expect(shortArea(null)).toBeNull();
});

describe("tripCoverUrl", () => {
  test("the upload first, then the first picked destination's photo, else none", () => {
    expect(
      tripCoverUrl({ coverBlob: "trips/t1/cover.jpg", destinations: [{ googlePlaceId: "p1" }] }),
    ).toBe("/files/trips/t1/cover.jpg");
    expect(tripCoverUrl({ coverBlob: null, destinations: [{}, { googlePlaceId: "p 2" }] })).toBe(
      "/place-photo?place=p%202",
    );
    expect(tripCoverUrl({ coverBlob: null, destinations: [{}] })).toBeNull();
  });
});
