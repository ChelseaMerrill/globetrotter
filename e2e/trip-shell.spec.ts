import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
const LONG = "Grandma's 90th + the great Scandinavian rail adventure (Oslo, Stockholm, Copenhagen)";
let tripId = "";
let title = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  title = `E2E Shell ${info.project.name} ${Date.now().toString(36)} ${LONG}`;
  const destinations = JSON.stringify([{ name: "Oslo, Norway" }, { name: "Stockholm, Sweden" }]);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${title}, ${destinations}::jsonb, '2027-08-03', '2027-08-24', 2027, 'Europe/Oslo')
    returning id`;
  tripId = trip.id;
  const names = ["Me", "Alex", "Priya", "Jordan", "Sam", "Marisol", "Theo", "Ana", "Kenji", "Rui"];
  for (const [i, name] of names.entries()) {
    await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i})`;
  }
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

test("header shows the trip; tabs switch sections", async ({ page }, info) => {
  await page.goto(`/trips/${tripId}`);
  // The full title is in the heading even when the phone clamps it to two lines.
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const travelers = page.getByLabel(/^Me, Alex, Priya, Jordan, Sam/).filter({ visible: true });
  await expect(travelers).toBeVisible();

  if (info.project.name === "phone") {
    await expect(page.getByText("Aug 3 – 24, 2027 · Oslo & Stockholm")).toBeVisible();
    await expect(travelers).toContainText("+8");
    // The app header gives way to the trip header on the phone.
    await expect(page.getByRole("navigation", { name: "Years" })).toBeHidden();
    await expect(page.getByRole("link", { name: "Back to 2027" })).toHaveAttribute(
      "href",
      "/year/2027",
    );
  } else {
    await expect(page.getByText("Tue, Aug 3 – Tue, Aug 24, 2027 · 22 days")).toBeVisible();
    await expect(page.getByText("Oslo, Norway · Stockholm, Sweden")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Years" })).toBeVisible();
    await expect(page.getByText(/^In [\d,]+ days$/)).toBeVisible();
  }

  const tabs = page.getByRole("navigation", { name: "Trip sections" });
  await expect(tabs.getByRole("link", { name: "Itinerary" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  for (const [name, path, heading] of [
    ["Ideas", "/ideas", "Ideas"],
    ["Costs", "/costs", "No costs yet"],
    ["Map", "/map", "Map"],
    ["Itinerary", "", "No plans yet"],
  ] as const) {
    await tabs.getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/trips/${tripId}${path}`);
    await expect(tabs.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main").getByRole("heading", { name: heading })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }
});

test("trip settings opens from the header and comes back", async ({ page }) => {
  await page.goto(`/trips/${tripId}/costs`);
  await page.getByRole("link", { name: "Trip settings" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/settings`);
  await expect(page.getByRole("button", { name: "Delete trip" })).toBeVisible();
  await page.getByRole("link", { name: "Back to trip" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}`);
});

test("an unknown trip shows not found", async ({ page }) => {
  await page.goto("/trips/00000000-0000-4000-8000-000000000000/ideas");
  await expect(page.getByRole("heading", { name: "Off the map" })).toBeVisible();
});

test("trip shell has no WCAG A/AA violations", async ({ page }) => {
  await page.goto(`/trips/${tripId}/ideas`);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
