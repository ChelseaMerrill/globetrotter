import { describe, expect, test } from "vitest";
import {
  boundsOf,
  byTown,
  cluster,
  filterPlaces,
  placeWhen,
  projector,
  sortPlaces,
  type MapPlace,
} from "./map";

const place = (over: Partial<MapPlace>): MapPlace => ({
  id: over.name ?? "x",
  kind: "item",
  name: "x",
  category: "sight",
  lat: 38.7,
  lng: -9.1,
  address: null,
  photoRef: null,
  googlePlaceId: null,
  notes: null,
  startDate: "2027-06-14",
  endDate: "2027-06-14",
  startTime: "10:00",
  allDay: false,
  ...over,
});

test("when a pin happens", () => {
  expect(placeWhen(place({}), true)).toBe("Mon, Jun 14 · 10:00");
  expect(placeWhen(place({}))).toBe("Jun 14 · 10:00");
  expect(placeWhen(place({ allDay: true, startTime: null }))).toBe("Jun 14");
  expect(placeWhen(place({ startDate: "2027-06-13", endDate: "2027-06-17" }))).toBe("Jun 13–17");
  expect(placeWhen(place({ startDate: "2027-06-29", endDate: "2027-07-02" }))).toBe("Jun 29–Jul 2");
  const idea = place({
    kind: "idea",
    startDate: null,
    address: "R. das Carmelitas 144, 4050-161 Porto, Portugal",
  });
  expect(placeWhen(idea, true)).toBe("Not scheduled · Porto");
  expect(placeWhen(idea)).toBe("Idea");
});

test("filters, order and towns", () => {
  const places = [
    place({ name: "Lello", kind: "idea", address: "x, 4050 Porto, Portugal" }),
    place({ name: "Ramiro", startDate: "2027-06-16", address: "y, 1150 Lisboa, Portugal" }),
    place({ name: "Belém", address: "z, 1400 Lisboa, Portugal" }),
  ];
  expect(filterPlaces(places, "ideas").map((p) => p.name)).toEqual(["Lello"]);
  expect(filterPlaces(places, "scheduled")).toHaveLength(2);
  expect(sortPlaces(places).map((p) => p.name)).toEqual(["Belém", "Ramiro", "Lello"]);
  expect(byTown(places).map((g) => [g.town, g.places.length])).toEqual([
    ["Lisboa", 2],
    ["Porto", 1],
  ]);
});

describe("sketch projection", () => {
  test("fits every point inside the margin, north up", () => {
    const pts = [
      { lat: 38.69, lng: -9.21 },
      { lat: 41.15, lng: -8.61 },
      { lat: 38.8, lng: -9.39 },
    ];
    const at = projector(pts, 390 / 600);
    for (const p of pts.map(at)) {
      expect(p.x).toBeGreaterThanOrEqual(0.14 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(0.86 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(0.14 - 1e-9);
      expect(p.y).toBeLessThanOrEqual(0.86 + 1e-9);
    }
    // Porto is north of Lisbon, so higher up.
    expect(at(pts[1]).y).toBeLessThan(at(pts[0]).y);
  });

  test("a lone point sits in the middle", () => {
    expect(projector([{ lat: 1, lng: 2 }], 1)({ lat: 1, lng: 2 })).toEqual({ x: 0.5, y: 0.5 });
    expect(boundsOf([])).toBeNull();
  });
});

test("cluster groups nearby points", () => {
  const pts = [
    { id: "a", x: 10, y: 10 },
    { id: "b", x: 20, y: 14 },
    { id: "c", x: 200, y: 200 },
    { id: "d", x: 15, y: 30 },
  ];
  expect(cluster(pts, 30).map((g) => g.map((p) => p.id))).toEqual([["a", "b", "d"], ["c"]]);
  expect(cluster(pts, 5)).toHaveLength(4);
});
