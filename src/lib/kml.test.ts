import { expect, test } from "vitest";
import { buildKml, kmlFileName } from "./kml";
import type { MapPlace } from "./map";

const place = (over: Partial<MapPlace>): MapPlace => ({
  id: "x",
  kind: "item",
  name: "x",
  category: "sight",
  lat: 38.6916,
  lng: -9.216,
  address: "Av. Brasília, 1400-038 Lisboa, Portugal",
  photoRef: null,
  googlePlaceId: null,
  notes: null,
  startDate: "2027-06-14",
  endDate: "2027-06-14",
  startTime: "10:00",
  allDay: false,
  ...over,
});

const places = [
  place({ id: "a", name: "Belém Tower", notes: "Go early & skip <lines>" }),
  place({ id: "b", name: "Time Out Market", category: "food", startTime: "13:00" }),
  place({
    id: "c",
    kind: "idea",
    name: "Livraria Lello",
    startDate: null,
    endDate: null,
    startTime: null,
    address: "R. das Carmelitas 144, 4050-161 Porto, Portugal",
    lat: 41.1469,
    lng: -8.6149,
  }),
];

test("folders, styles, descriptions and escaping", () => {
  const kml = buildKml("Portugal & the Crew", places, { items: true, ideas: true });
  expect(kml).toContain("<name>Portugal &amp; the Crew</name>");
  expect(kml).toMatch(/<Folder><name>Itinerary<\/name>.*Belém Tower.*Time Out Market.*<\/Folder>/s);
  expect(kml).toMatch(/<Folder><name>Ideas<\/name>.*Livraria Lello.*<\/Folder>/s);
  // Sight is #245f82 → aabbggrr ff825f24.
  expect(kml).toContain('<Style id="sight"><IconStyle><color>ff825f24</color>');
  expect(kml).toContain('<Style id="sight-idea">');
  expect(kml).toContain("<coordinates>-9.216,38.6916,0</coordinates>");
  expect(kml).toContain(
    "<description>Sight\nMon, Jun 14 · 10:00\nAv. Brasília, 1400-038 Lisboa, Portugal\nNotes: Go early &amp; skip &lt;lines&gt;</description>",
  );
  expect(kml).toContain("<description>Sight\nNot scheduled · Porto\n");
});

test("leaving out ideas drops their folder and styles", () => {
  const kml = buildKml("Trip", places, { items: true, ideas: false });
  expect(kml).not.toContain("Ideas");
  expect(kml).not.toContain("sight-idea");
  expect(buildKml("Trip", places, { items: false, ideas: false })).not.toContain("<Folder>");
});

test("file names", () => {
  expect(kmlFileName("Portugal with the Crew")).toBe("Portugal-with-the-Crew.kml");
  expect(kmlFileName("Café & Crêpes: Paris!")).toBe("Cafe-Crepes-Paris.kml");
  expect(kmlFileName("東京")).toBe("Trip.kml");
});
