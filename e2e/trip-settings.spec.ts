import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
let tripId = "";
let title = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  title = `E2E Settings ${info.project.name} ${Date.now().toString(36)}`;
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${title}, ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2027-06-12', '2027-06-21', 2027, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  const ids: Record<string, string> = {};
  for (const [i, name] of ["Me", "Alex", "Priya"].entries()) {
    const [t] = await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i}) returning id`;
    ids[name] = t.id;
  }
  // Alex paid a dinner split with Me, so Alex can't be removed.
  const [cost] = await sql`
    insert into cost (trip_id, date, description, category, amount_home, home_currency,
      amount_orig, currency_orig, fx_rate, paid_by, split_method)
    values (${tripId}, '2027-06-12', 'Dinner', 'food', 6000, 'USD', 6000, 'USD', 1,
      ${ids.Alex}, 'equal') returning id`;
  await sql`
    insert into cost_share (cost_id, traveler_id, amount_home, amount_orig)
    values (${cost.id}, ${ids.Alex}, 3000, 3000), (${cost.id}, ${ids.Me}, 3000, 3000)`;
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

const travelers = (page: Page) =>
  page.getByRole("list", { name: "Travelers" }).getByRole("listitem");
// The settings page stays mounted (hidden) after leaving it; its delete dialog has a
// "Trip name" box too, so target the trip form's own field.
const tripName = (page: Page) => page.locator("#trip-title");

test("rename, add and remove travelers; someone on a cost stays", async ({ page }) => {
  await page.goto(`/trips/${tripId}/settings`);
  await expect(travelers(page).first()).toContainText("Always included");
  await expect(travelers(page).filter({ hasText: "Alex" })).toContainText("On 1 cost");
  await expect(travelers(page).filter({ hasText: "Priya" })).toContainText("Not on any costs yet");

  // Rename: repeats are refused, a new name sticks.
  await page.getByRole("button", { name: "Rename Priya" }).click();
  let dialog = page.getByRole("dialog", { name: "Edit Priya" });
  await dialog.getByLabel("Name").fill("alex");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("alex is already on this trip.")).toBeVisible();
  await dialog.getByLabel("Name").fill("Priya S");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Rename Priya S" })).toBeVisible();

  // Add, then remove with confirmation.
  await page.getByRole("button", { name: "Add traveler" }).click();
  dialog = page.getByRole("dialog", { name: "Add traveler" });
  await dialog.getByLabel("Name").fill("Jordan");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Rename Jordan" }).click();
  dialog = page.getByRole("dialog", { name: "Edit Jordan" });
  await dialog.getByRole("button", { name: "Remove from trip" }).click();
  await expect(dialog.getByText(/no balances change/)).toBeVisible();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Rename Jordan" })).toHaveCount(0);

  // Alex is on a cost: no remove, and the reason is given.
  await page.getByRole("button", { name: "Rename Alex" }).click();
  dialog = page.getByRole("dialog", { name: "Edit Alex" });
  await expect(dialog.getByText(/Alex is on 1 cost\. Take them off those first/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Remove from trip" })).toHaveCount(0);

  const names = await sql`select name from traveler where trip_id = ${tripId} order by sort_order`;
  expect(names.map((r) => r.name)).toEqual(["Me", "Alex", "Priya S"]);
});

test("edit the trip's details from settings", async ({ page }) => {
  await page.goto(`/trips/${tripId}/settings`);
  await page.getByRole("link", { name: /^Name/ }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/edit`);
  await expect(tripName(page)).toHaveValue(title);
  await expect(page.getByLabel("Start")).toHaveValue("2027-06-12");
  await expect(page.getByRole("button", { name: "Remove Lisbon, Portugal" })).toBeVisible();
  // Travelers are managed in settings, not here.
  await expect(page.getByLabel("Add a traveler")).toHaveCount(0);

  await tripName(page).fill(`${title} renamed`);
  await page.getByLabel("End").fill("2027-06-23");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/settings`);
  const details = page.getByRole("list", { name: "Trip details" });
  await expect(details).toContainText(`${title} renamed`);
  await expect(details).toContainText("Jun 12 – 23, 2027");

  await page.getByRole("link", { name: "Back to trip" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${title} renamed` })).toBeVisible();
});

test("trip settings has no WCAG A/AA violations", async ({ page }) => {
  await page.goto(`/trips/${tripId}/settings`);
  await expect(page.getByRole("button", { name: "Rename Alex" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
