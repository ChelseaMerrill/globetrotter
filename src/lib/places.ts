import type { PlaceCategory } from "./categories";

/** A Places search result, before the owner picks one. */
export type PlaceHit = { googlePlaceId: string; name: string; address: string | null };

/** Place details as the app keeps them (the `place` table). */
export type PlaceInfo = {
  googlePlaceId: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  types: string[];
  photoRef: string | null;
  rating: number | null;
  priceLevel: number | null;
  hours: string[] | null;
  website: string | null;
  timeZone: string | null;
};

// Google place types (Places API New, table A) → the app's categories.
// The first match wins, so more specific groups come first.
const groups: [PlaceCategory, RegExp][] = [
  [
    "lodging",
    /^(lodging|hotel|motel|hostel|resort_hotel|bed_and_breakfast|guest_house|inn|campground|camping_cabin|cottage|farmstay|private_guest_room|budget_japanese_inn|japanese_inn|extended_stay_hotel)$/,
  ],
  [
    "transport",
    /^(airport|international_airport|train_station|bus_station|bus_stop|transit_station|subway_station|light_rail_station|ferry_terminal|heliport|taxi_stand|park_and_ride|transit_depot)$/,
  ],
  ["tour", /^(tour_agency|travel_agency|tourist_information_center)$/],
  [
    "food",
    /(restaurant|^cafe$|^coffee_shop$|^bar$|^pub$|^wine_bar$|^bakery$|^food$|^food_court$|^meal_takeaway$|^meal_delivery$|^ice_cream_shop$|^dessert_shop$|^confectionery$|^deli$|^diner$|^bistro$|^brewpub$|^cafeteria$|^tea_house$|^juice_shop$|^bar_and_grill$)/,
  ],
  [
    "activity",
    /^(amusement_park|aquarium|zoo|water_park|spa|night_club|bowling_alley|movie_theater|stadium|arena|casino|hiking_area|ski_resort|golf_course|marina|winery|performing_arts_theater|concert_hall|opera_house|amphitheatre|karaoke|escape_room|ferris_wheel|roller_coaster|wildlife_park|botanical_garden|swimming_pool|sports_activity_location)$/,
  ],
  [
    "sight",
    /^(tourist_attraction|museum|art_gallery|church|place_of_worship|mosque|synagogue|hindu_temple|historical_landmark|historical_place|monument|cultural_landmark|cultural_center|sculpture|castle|palace|fortress|landmark|plaza|observation_deck|park|national_park|state_park|garden|beach|library|city_hall|bridge|lighthouse|visitor_center)$/,
  ],
];

/** The category to suggest for a place, from its primary type then its other types. */
export function suggestCategory(types: readonly string[], primaryType?: string | null) {
  for (const t of [primaryType, ...types]) {
    if (!t) continue;
    for (const [category, re] of groups) if (re.test(t)) return category;
  }
  return "other" satisfies PlaceCategory;
}

const priceLevels = [
  "PRICE_LEVEL_FREE",
  "PRICE_LEVEL_INEXPENSIVE",
  "PRICE_LEVEL_MODERATE",
  "PRICE_LEVEL_EXPENSIVE",
  "PRICE_LEVEL_VERY_EXPENSIVE",
];

/** Places API price level ("PRICE_LEVEL_MODERATE") → 0–4, or null. */
export function priceLevelNumber(level: string | null | undefined) {
  const i = level ? priceLevels.indexOf(level) : -1;
  return i < 0 ? null : i;
}

/** 0–4 → words, so no currency symbol is guessed. */
export function priceLabel(level: number | null) {
  return level === null
    ? null
    : (["Free", "Inexpensive", "Moderate", "Expensive", "Very expensive"][level] ?? null);
}

/** "https://www.timeoutmarket.com/lisboa/" → "timeoutmarket.com". */
export function siteLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Google Maps directions to a place (opens the Maps app on phones). */
export function directionsUrl(p: { name: string; googlePlaceId?: string | null }) {
  const q = new URLSearchParams({ api: "1", destination: p.name });
  if (p.googlePlaceId) q.set("destination_place_id", p.googlePlaceId);
  return `https://www.google.com/maps/dir/?${q}`;
}

/** The app's own URL for a Google place photo (keeps the API key on the server). */
export function placePhotoUrl(photoRef: string) {
  return `/place-photo?ref=${encodeURIComponent(photoRef)}`;
}
