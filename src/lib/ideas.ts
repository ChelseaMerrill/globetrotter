import { placeCategories, type PlaceCategory } from "./categories";

export const MAX_IDEA_NAME = 120;
export const MAX_IDEA_NOTES = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IdeaErrors = Partial<Record<"name" | "category" | "notes", string>>;
export type ValidIdea = {
  name: string;
  category: PlaceCategory;
  notes: string | null;
  placeId: string | null;
};

/** Validates a new or edited idea (F8). `placeId` is the app's `place` row, if picked. */
export function parseIdeaInput(raw: {
  name: string;
  category: string;
  notes: string;
  placeId: string;
}): { ok: true; value: ValidIdea } | { ok: false; errors: IdeaErrors } {
  const errors: IdeaErrors = {};
  const name = raw.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = "Give it a name, or pick a place.";
  else if (name.length > MAX_IDEA_NAME) errors.name = `Keep it under ${MAX_IDEA_NAME} characters.`;
  const category = raw.category in placeCategories ? (raw.category as PlaceCategory) : null;
  if (!category) errors.category = "Pick a category.";
  const notes = raw.notes.replace(/\r\n/g, "\n").trim();
  if (notes.length > MAX_IDEA_NOTES)
    errors.notes = `Keep notes under ${MAX_IDEA_NOTES} characters.`;
  if (Object.keys(errors).length || !category) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      category,
      notes: notes || null,
      placeId: UUID.test(raw.placeId) ? raw.placeId : null,
    },
  };
}

export const ideaStatuses = {
  idea: "Idea",
  planned: "Planned",
  booked: "Booked",
  done: "Done",
} as const;
export type IdeaStatus = keyof typeof ideaStatuses;

export type IdeaFilter = { category: PlaceCategory | "all"; status: IdeaStatus | "all" };

/** Ideas matching the category and status filters (F9). */
export function filterIdeas<T extends { category: PlaceCategory; status: IdeaStatus }>(
  ideas: readonly T[],
  f: IdeaFilter,
): T[] {
  return ideas.filter(
    (i) =>
      (f.category === "all" || i.category === f.category) &&
      (f.status === "all" || i.status === f.status),
  );
}

/** How many ideas are in each category, in the app's category order, skipping empty ones. */
export function categoryCounts(ideas: readonly { category: PlaceCategory }[]) {
  return (Object.keys(placeCategories) as PlaceCategory[])
    .map((category) => ({ category, count: ideas.filter((i) => i.category === category).length }))
    .filter((c) => c.count > 0);
}
