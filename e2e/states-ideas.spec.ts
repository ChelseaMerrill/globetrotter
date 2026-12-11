import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";
import { clearFailures, failSections } from "./faults";

// States pass for Ideas (#27, S-Ideas): empty, loading, error, offline, no photo.
const sql = neon(process.env.DATABASE_URL!);
let tripId = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Ideas states ${info.project.name} ${Date.now().toString(36)}`},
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

const axe = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
const cards = (page: Page) => page.getByRole("list", { name: "Ideas" }).getByRole("listitem");

async function addIdea(name: string, category = "food", notes: string | null = null) {
  const [i] = await sql`
    insert into idea (trip_id, name, category, notes) values (${tripId}, ${name}, ${category}, ${notes})
    returning id`;
  return i.id as string;
}

test("empty board invites the first idea", async ({ page }) => {
  await page.goto(`/trips/${tripId}/ideas`);
  await expect(page.getByRole("heading", { name: "Pin some ideas" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("link", { name: "Add an idea" })).toBeVisible();
  await shot(page, "empty");
  expect((await axe(page)).violations).toEqual([]);
});

test("the board shows a skeleton while it loads", async ({ page }) => {
  await addIdea("Time Out Market");
  // Hold the page's data stream so the Suspense fallback stays up.
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(`**/trips/${tripId}/ideas`, async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const res = await route.fetch();
    const body = await res.text();
    // Serve only the shell (everything before the streamed board), then the rest.
    const cut = body.indexOf("Time Out Market");
    await route.fulfill({ response: res, body: cut > 0 ? body.slice(0, cut) : body });
    release();
  });
  await page.goto(`/trips/${tripId}/ideas`, { waitUntil: "commit" });
  await held;
  const loading = page.locator("main [aria-busy=true]");
  await expect(loading).toBeVisible({ timeout: 15_000 });
  await expect(loading.locator(".masonry .mcol")).toHaveCount(2);
  await shot(page, "loading");
});

test("board error: inline alert, Retry loads it", async ({ page, context }) => {
  await addIdea("Belém Tower", "sight");
  await failSections(context, ["ideas"]);
  await page.goto(`/trips/${tripId}/ideas`);
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load ideas" });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  // The trip's header and tabs stay.
  await expect(page.getByRole("navigation", { name: "Trip sections" })).toBeVisible();
  await shot(page, "error");
  expect((await axe(page)).violations).toEqual([]);

  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(cards(page)).toHaveCount(1, { timeout: 15_000 });
  await expect(alert).toHaveCount(0);
});

test("idea detail error: inline alert, back to ideas, Retry loads it", async ({
  page,
  context,
}) => {
  const id = await addIdea("Belém Tower", "sight");
  await failSections(context, ["ideas"]);
  await page.goto(`/trips/${tripId}/ideas/${id}`);
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load this idea" });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Back to ideas" })).toHaveAttribute(
    "href",
    `/trips/${tripId}/ideas`,
  );
  await shot(page, "detail-error");
  expect((await axe(page)).violations).toEqual([]);

  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Belém Tower" })).toBeVisible({
    timeout: 15_000,
  });
});

test("Places search failed: Retry searches again, or save as text only", async ({
  page,
  context,
}) => {
  await page.goto(`/trips/${tripId}/ideas/new`);
  await expect(page.getByRole("heading", { name: "Add idea" })).toBeVisible({ timeout: 15_000 });
  await failSections(context, ["places"]);
  await page.getByLabel("Search places").fill("Belém Tower");
  const alert = page.getByRole("alert").filter({ hasText: "Google Places isn’t responding" });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(alert).toContainText("You can still save it by name and add details later.");
  const textOnly = page.getByRole("button", { name: "Save “Belém Tower” as text only" });
  await expect(textOnly).toBeVisible();
  await shot(page, "places-error");
  expect((await axe(page)).violations).toEqual([]);

  // Still down: Retry searches again and fails again.
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Searching…")).toBeVisible();
  await expect(alert).toBeVisible({ timeout: 15_000 });

  // Back up: Retry shows results.
  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  const places = page.getByRole("list", { name: "Places" });
  await expect(places.getByRole("button", { name: /Belém Tower/ })).toBeVisible({
    timeout: 15_000,
  });
  await expect(alert).toHaveCount(0);

  // Down again with a new query: save it by name instead.
  await failSections(context, ["places"]);
  await page.getByLabel("Search places").fill("Pastéis de Belém");
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Save “Pastéis de Belém” as text only" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Pastéis de Belém");
  await page.getByLabel("Category").selectOption("food");
  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/ideas`, { timeout: 15_000 });
  await expect(cards(page)).toContainText("Pastéis de Belém");
  const [idea] = await sql`select name, category, place_id from idea where trip_id = ${tripId}`;
  expect(idea).toEqual({ name: "Pastéis de Belém", category: "food", place_id: null });
});

test("an idea without a photo shows its name on its category color", async ({ page }) => {
  const id = await addIdea("Taberna da Rua das Flores", "food", "ask Priya");
  await page.goto(`/trips/${tripId}/ideas`);
  const card = cards(page).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  const fallback = card.locator("[data-fallback]");
  await expect(fallback).toHaveClass(/c-food/);
  await expect(fallback).toContainText("Taberna da Rua das Flores");
  await shot(page, "no-photo");

  await page.goto(`/trips/${tripId}/ideas/${id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Taberna da Rua das Flores" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("main [data-fallback]").first()).toHaveClass(/c-food/);
  await shot(page, "no-photo-detail");
});

test("offline: the board stays readable and adding is paused", async ({ page, context }) => {
  await addIdea("Time Out Market");
  await page.goto(`/trips/${tripId}/ideas`);
  await expect(cards(page)).toHaveCount(1, { timeout: 15_000 });
  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "You’re offline" })).toBeVisible();
  const add = page.getByRole("link", { name: /Add idea/ }).last();
  await expect(add).toHaveAttribute("aria-disabled", "true");
  await shot(page, "offline");
  await context.setOffline(false);
});
