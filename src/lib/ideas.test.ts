import { expect, test } from "vitest";
import { categoryCounts, filterIdeas, parseIdeaInput } from "./ideas";

const id = "4f8a1c2e-1234-4abc-9def-0123456789ab";

test("a picked place with notes", () => {
  expect(
    parseIdeaInput({
      name: "  Time Out   Market Lisboa ",
      category: "food",
      notes: "go hungry — Sam’s tip\r\n",
      placeId: id,
    }),
  ).toEqual({
    ok: true,
    value: {
      name: "Time Out Market Lisboa",
      category: "food",
      notes: "go hungry — Sam’s tip",
      placeId: id,
    },
  });
});

test("by name only; bad place id ignored", () => {
  const r = parseIdeaInput({ name: "Miradouro", category: "sight", notes: " ", placeId: "x" });
  expect(r).toEqual({
    ok: true,
    value: { name: "Miradouro", category: "sight", notes: null, placeId: null },
  });
});

test("errors", () => {
  expect(
    parseIdeaInput({ name: " ", category: "nope", notes: "x".repeat(1001), placeId: "" }),
  ).toEqual({
    ok: false,
    errors: {
      name: "Give it a name, or pick a place.",
      category: "Pick a category.",
      notes: "Keep notes under 1000 characters.",
    },
  });
});

test("filters and category counts", () => {
  const ideas = [
    { id: "a", category: "food", status: "idea" },
    { id: "b", category: "sight", status: "booked" },
    { id: "c", category: "food", status: "planned" },
  ] as const;
  expect(filterIdeas(ideas, { category: "all", status: "all" })).toHaveLength(3);
  expect(filterIdeas(ideas, { category: "food", status: "all" }).map((i) => i.id)).toEqual([
    "a",
    "c",
  ]);
  expect(filterIdeas(ideas, { category: "food", status: "planned" }).map((i) => i.id)).toEqual([
    "c",
  ]);
  expect(categoryCounts(ideas)).toEqual([
    { category: "food", count: 2 },
    { category: "sight", count: 1 },
  ]);
});
