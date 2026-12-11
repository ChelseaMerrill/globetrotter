import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

// Places search uses canned results in tests (PLACES_PROVIDER=fake).
const sql = neon(process.env.DATABASE_URL!);
let tripId = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Ideas ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2027-06-12', '2027-06-21', 2027, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  await sql`insert into traveler (trip_id, name, is_me) values (${tripId}, 'Me', true)`;
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

async function openAddIdea(page: Page) {
  await page.goto(`/trips/${tripId}/ideas`);
  await expect(page.getByRole("heading", { name: "No ideas yet" })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("link", { name: "Add an idea" }).click();
  // First visit compiles the page in dev; allow for a busy machine.
  await expect(page.getByRole("heading", { name: "Add idea" })).toBeVisible({ timeout: 15_000 });
}

// Flow 2: Ideas → search "Time Out Market" → save with a note → it's in the list.
test("search Google Places, pick a result, add a note and save", async ({ page }) => {
  await openAddIdea(page);
  await page.getByLabel("Search places").fill("Time Out Market");
  const places = page.getByRole("list", { name: "Places" });
  await expect(places.getByRole("button")).toHaveCount(2);
  await expect(places).toContainText("Time Out Market Porto");
  await expect(page.getByText("Results from Google Places")).toBeVisible();
  await shot(page, "idea-search");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await places.getByRole("button", { name: /Time Out Market Lisboa/ }).click();
  const details = page.getByRole("region", { name: "Place details" });
  await expect(details).toContainText("Time Out Market Lisboa");
  await expect(details).toContainText("★ 4.5 · Moderate");
  await expect(details.getByRole("link", { name: "timeoutmarket.com" })).toBeVisible();
  await expect(page.getByLabel("Category")).toHaveValue("food");
  await expect(page.getByText("suggested from Google")).toBeVisible();
  await page.getByLabel("Your notes").fill("go hungry — Sam’s tip");
  await shot(page, "idea-picked");
  const picked = await new AxeBuilder({ page }).analyze();
  expect(picked.violations).toEqual([]);

  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/ideas`, { timeout: 15_000 });
  await expect(page.getByText("Idea saved")).toBeVisible();
  const card = page.getByRole("list", { name: "Ideas" }).getByRole("listitem");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Time Out Market Lisboa");
  await expect(card).toContainText("Restaurant");
  await expect(card).toContainText("go hungry — Sam’s tip");
  await shot(page, "ideas-list");

  const [idea] = await sql`
    select i.name, i.category, i.notes, i.status, p.google_place_id, p.time_zone
    from idea i join place p on p.id = i.place_id where i.trip_id = ${tripId}`;
  expect(idea).toEqual({
    name: "Time Out Market Lisboa",
    category: "food",
    notes: "go hungry — Sam’s tip",
    status: "idea",
    google_place_id: "fake-time-out-lisboa",
    time_zone: "Europe/Lisbon",
  });
});

test("add an idea by name when Places has nothing", async ({ page }) => {
  await openAddIdea(page);
  await page.getByLabel("Search places").fill("Miradouro secreto");
  await expect(page.getByText("No places found for “Miradouro secreto”.")).toBeVisible();
  await page.getByRole("button", { name: "Add “Miradouro secreto” by name" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Miradouro secreto");
  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page.getByText("Pick a category.")).toBeVisible();
  await page.getByLabel("Category").selectOption("sight");
  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/ideas`, { timeout: 15_000 });
  await expect(page.getByRole("list", { name: "Ideas" })).toContainText("Miradouro secreto");
  const [idea] = await sql`select category, place_id from idea where trip_id = ${tripId}`;
  expect(idea).toEqual({ category: "sight", place_id: null });
});
