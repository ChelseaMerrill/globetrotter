import { describe, expect, test } from "vitest";
import { directionsUrl, priceLabel, priceLevelNumber, siteLabel, suggestCategory } from "./places";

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
