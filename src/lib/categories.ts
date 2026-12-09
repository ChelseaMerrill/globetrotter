import type { IconName } from "@/components/icon";

/**
 * One color and one icon per category, used everywhere (Ideas, Itinerary, Costs, Map).
 * `tone` maps to the c-*, p-* classes in globetrotter.css. Cost categories share
 * tones with place categories, as on the Visual system board.
 */
export type Tone = "food" | "sight" | "act" | "tour" | "lodge" | "trans" | "other";

type CategoryStyle = { label: string; tone: Tone; icon: IconName };

export const placeCategories = {
  food: { label: "Restaurant", tone: "food", icon: "food" },
  sight: { label: "Sight", tone: "sight", icon: "sight" },
  activity: { label: "Activity", tone: "act", icon: "activity" },
  tour: { label: "Tour", tone: "tour", icon: "tour" },
  lodging: { label: "Lodging", tone: "lodge", icon: "lodging" },
  transport: { label: "Transport hub", tone: "trans", icon: "transport" },
  other: { label: "Other", tone: "other", icon: "other" },
} as const satisfies Record<string, CategoryStyle>;

export const costCategories = {
  transportation: { label: "Transportation", tone: "trans", icon: "transport" },
  accommodations: { label: "Accommodations", tone: "lodge", icon: "lodging" },
  food: { label: "Food", tone: "food", icon: "food" },
  tours: { label: "Tours", tone: "tour", icon: "tour" },
  misc: { label: "Miscellaneous", tone: "other", icon: "other" },
} as const satisfies Record<string, CategoryStyle>;

export type PlaceCategory = keyof typeof placeCategories;
export type CostCategory = keyof typeof costCategories;
