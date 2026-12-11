import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

// Receipt reading uses a canned result in tests (RECEIPT_READER=fake): the
// photo's file name picks it — "blurry" can't be read, "partial" leaves blanks.
const sql = neon(process.env.DATABASE_URL!);
let tripId = "";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Scan ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2026-06-12', '2026-06-21', 2026, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  for (const [i, name] of ["Me", "Alex"].entries()) {
    await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i})`;
  }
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

async function openCapture(page: Page) {
  await page.goto(`/trips/${tripId}/costs`);
  await page.getByRole("link", { name: "Scan a receipt" }).click();
  // First visit compiles the page in dev; allow for a busy machine.
  await expect(page.getByRole("heading", { name: "Scan receipt" })).toBeVisible({
    timeout: 15_000,
  });
}

const choose = (page: Page, name: string) =>
  page.getByLabel("Choose a photo", { exact: true }).setInputFiles({
    name,
    mimeType: "image/png",
    buffer: png,
  });

test("scan a receipt with blanks, fix them, then save the cost", async ({ page }) => {
  await openCapture(page);
  await expect(page.getByText("Fit the whole receipt inside the corners")).toBeVisible();
  await shot(page, "scan-capture");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await choose(page, "partial-dinner.png");
  await expect(page.getByRole("heading", { name: "Review items" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("Step 2 of 4")).toBeVisible();
  await expect(page.getByText("2 fields couldn’t be read — they’re highlighted")).toBeVisible();
  const offBy = () => page.getByRole("alert").filter({ hasText: "Off by" });
  const lines = page.getByRole("list", { name: "Line items" }).getByRole("listitem");
  await expect(lines).toHaveCount(5);
  await expect(page.getByLabel("Item 3 name")).toHaveClass(/warn/);
  await expect(page.getByLabel("Total", { exact: true })).toHaveClass(/warn/);

  // The draft survives a reload.
  await page.reload();
  await expect(page.getByLabel("Item 1 name")).toHaveValue("Gambas al ajillo", {
    timeout: 15_000,
  });

  await page.getByLabel("Item 3 name").fill("Amêijoas");
  await page.getByLabel("Total", { exact: true }).fill("180.00");
  await expect(offBy()).toContainText("Off by €4.30");
  await shot(page, "scan-review");
  await expect(offBy()).toContainText("Items + tax + tip = €175.70, receipt says €180.00.");
  await page.getByLabel("Total", { exact: true }).fill("175.70");
  await expect(offBy()).toHaveCount(0);
  const review = await new AxeBuilder({ page }).analyze();
  expect(review.violations).toEqual([]);

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Add cost" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Description")).toHaveValue("Cervejaria Ramiro");
  await expect(page.getByLabel("Amount")).toHaveValue("175.70");
  await expect(page.getByText("Scanned receipt")).toBeVisible();
  await shot(page, "scan-add-cost");
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("button", { name: "Save cost" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/costs`, { timeout: 15_000 });

  const [cost] = await sql`
    select c.id, c.amount_orig, c.currency_orig, c.date::text as date, c.receipt_blob, d.image_blob, d.state
    from cost c join receipt_draft d on d.cost_id = c.id where c.trip_id = ${tripId}`;
  expect(cost).toMatchObject({
    amount_orig: 17570,
    currency_orig: "EUR",
    date: "2026-06-16",
    state: "saved",
  });
  expect(cost.receipt_blob).toBe(cost.image_blob);
  const [draft] = await sql`select extracted from receipt_draft where cost_id = ${cost.id}`;
  expect(draft.extracted.lines[2]).toEqual({ name: "Amêijoas", quantity: 1, amount: 2400 });
});

test("an unreadable photo offers a retake or entering it by hand", async ({ page }) => {
  await openCapture(page);
  await choose(page, "blurry.png");
  await expect(page.getByRole("heading", { name: "We couldn’t read that one" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("button", { name: "Retake photo" })).toBeVisible();
  await shot(page, "scan-unreadable");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await page.getByRole("button", { name: "Enter it by hand" }).click();
  await expect(page.getByRole("heading", { name: "Add cost" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Scan a receipt instead" })).toBeVisible();
  const drafts = await sql`select id from receipt_draft where trip_id = ${tripId}`;
  expect(drafts).toHaveLength(0);
});

test("scanning needs a connection", async ({ page, context }) => {
  await openCapture(page);
  await context.setOffline(true);
  await expect(page.getByRole("heading", { name: "Scanning needs a connection" })).toBeVisible();
  await expect(page.getByLabel("Take photo", { exact: true })).toBeDisabled();
  await shot(page, "scan-offline");
  await context.setOffline(false);
  await expect(page.getByText("Fit the whole receipt inside the corners")).toBeVisible();
});
