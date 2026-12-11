import { placeCategories, type PlaceCategory } from "./categories";
import { placeWhen, sortPlaces, type MapPlace } from "./map";

/* ---------- Export to Google My Maps (F29) ---------- */

/** Category colors (as in globetrotter.css), "#rrggbb". */
const colors: Record<PlaceCategory, string> = {
  food: "#a84a2b",
  sight: "#245f82",
  activity: "#3f6339",
  tour: "#6e4572",
  lodging: "#74510f",
  transport: "#3f4c5a",
  other: "#5f564b",
};

/** KML colors are aabbggrr. */
function kmlColor(hex: string) {
  const [r, g, b] = [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)];
  return `ff${b}${g}${r}`;
}

const xml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/** "Portugal with the Crew!" → "Portugal-with-the-Crew.kml". */
export function kmlFileName(title: string) {
  const base = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "Trip"}.kml`;
}

const styleId = (c: PlaceCategory, idea: boolean) => `${c}${idea ? "-idea" : ""}`;

function style(c: PlaceCategory, idea: boolean) {
  // Solid paddles for scheduled places, circles for ideas (My Maps keeps the color).
  const icon = idea
    ? "https://maps.google.com/mapfiles/kml/paddle/wht-circle.png"
    : "https://maps.google.com/mapfiles/kml/paddle/wht-blank.png";
  return `<Style id="${styleId(c, idea)}"><IconStyle><color>${kmlColor(colors[c])}</color><scale>1.1</scale><Icon><href>${icon}</href></Icon></IconStyle></Style>`;
}

function placemark(p: MapPlace) {
  const lines = [
    placeCategories[p.category].label,
    placeWhen(p, true),
    p.address,
    p.notes ? `Notes: ${p.notes}` : null,
  ].filter(Boolean) as string[];
  return [
    "<Placemark>",
    `<name>${xml(p.name)}</name>`,
    `<description>${xml(lines.join("\n"))}</description>`,
    `<styleUrl>#${styleId(p.category, p.kind === "idea")}</styleUrl>`,
    `<Point><coordinates>${p.lng},${p.lat},0</coordinates></Point>`,
    "</Placemark>",
  ].join("");
}

/**
 * A KML document for import into Google My Maps: one folder for itinerary
 * places and one for unscheduled ideas, colored by category, each pin
 * described with its category, time, address and notes.
 */
export function buildKml(
  title: string,
  places: MapPlace[],
  include: { items: boolean; ideas: boolean },
): string {
  const sorted = sortPlaces(places);
  const folders = [
    include.items && { name: "Itinerary", list: sorted.filter((p) => p.kind === "item") },
    include.ideas && { name: "Ideas", list: sorted.filter((p) => p.kind === "idea") },
  ].filter((f): f is { name: string; list: MapPlace[] } => !!f && f.list.length > 0);
  const used = new Set(
    folders.flatMap((f) => f.list.map((p) => `${p.category}|${p.kind === "idea"}`)),
  );
  const styles = [...used].map((k) => {
    const [c, idea] = k.split("|");
    return style(c as PlaceCategory, idea === "true");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    "<Document>",
    `<name>${xml(title)}</name>`,
    ...styles,
    ...folders.map(
      (f) => `<Folder><name>${f.name}</name>${f.list.map(placemark).join("")}</Folder>`,
    ),
    "</Document>",
    "</kml>",
    "",
  ].join("\n");
}
