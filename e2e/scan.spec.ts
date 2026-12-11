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
  for (const [i, name] of ["Me", "Alex", "Priya", "Jordan"].entries()) {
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

/** Taps the people who had a line on the Assign step. */
async function assign(page: Page, item: string, people: string[]) {
  const group = page.getByRole("group", { name: `Who had ${item}` });
  for (const name of people) await group.getByRole("button", { name, exact: true }).click();
}

// Flow 6: dinner at Cervejaria Ramiro, €187.40, paid by Priya, split item by item.
test("scan, fix blanks, assign items, then save an itemized cost", async ({ page }) => {
  await openCapture(page);
  await expect(page.getByText("Fit the whole receipt inside the corners")).toBeVisible();
  await shot(page, "scan-capture");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  // Step 2: review. Two fields couldn't be read.
  await choose(page, "partial-dinner.png");
  await expect(page.getByRole("heading", { name: "Review items" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("Step 2 of 4")).toBeVisible();
  await expect(page.getByText("2 fields couldn’t be read — they’re highlighted")).toBeVisible();
  const offBy = () => page.getByRole("alert").filter({ hasText: "Off by" });
  const lines = page.getByRole("list", { name: "Line items" }).getByRole("listitem");
  await expect(lines).toHaveCount(7);
  await expect(page.getByLabel("Item 3 name")).toHaveClass(/warn/);
  await expect(page.getByLabel("Total", { exact: true })).toHaveClass(/warn/);
  await expect(page.getByLabel("Merchant")).toHaveValue("Cervejaria Ramiro");

  // The draft survives a reload.
  await page.reload();
  await expect(page.getByLabel("Item 1 name")).toHaveValue("Gambas al ajillo", {
    timeout: 15_000,
  });

  await page.getByLabel("Item 3 name").fill("Amêijoas à Bulhão Pato");
  await page.getByLabel("Total", { exact: true }).fill("190.00");
  await expect(offBy()).toContainText("Off by €2.60");
  await expect(offBy()).toContainText("Items + tax + tip = €187.40, receipt says €190.00.");
  await page.getByLabel("Total", { exact: true }).fill("187.40");
  await expect(offBy()).toHaveCount(0);
  await expect(page.getByText("Items, tax and tip add up to the total")).toBeVisible();
  await shot(page, "scan-review");
  const review = await new AxeBuilder({ page }).analyze();
  expect(review.violations).toEqual([]);

  // Step 3: who had what.
  await page.getByRole("button", { name: "Next: who had what" }).click();
  await expect(page.getByRole("heading", { name: "Who had what?" })).toBeVisible();
  await assign(page, "Gambas al ajillo", ["Me", "Alex"]);
  await assign(page, "Carabineiro", ["Priya"]);
  await assign(page, "Amêijoas à Bulhão Pato", ["Me", "Alex", "Priya", "Jordan"]);
  await assign(page, "Prego no pão", ["Me", "Alex", "Priya", "Jordan"]);
  await assign(page, "Alvarinho, bottle", ["Me", "Priya", "Jordan"]);
  await assign(page, "Imperial (beer)", ["Alex", "Jordan"]);
  await expect(page.getByText("€19.00 each")).toBeVisible();
  await expect(page.getByText("1 item left · €4.20")).toBeVisible();
  await page.getByRole("button", { name: "Review split" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Assign every item first." }),
  ).toBeVisible();
  await shot(page, "scan-assign");
  const assignAxe = await new AxeBuilder({ page }).analyze();
  expect(assignAxe.violations).toEqual([]);
  await page.getByRole("button", { name: "Assign to everyone" }).click();
  await expect(page.getByText("Not assigned")).toHaveCount(0);

  // A reload keeps the step and the assignments once saved.
  await page.getByRole("button", { name: "Review split" }).click();
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible({ timeout: 15_000 });

  // Step 4: summary. Items + a proportional share of €25.20 tax and tip.
  const split = page.getByRole("table", { name: "Who pays what" });
  const row = (name: string) => split.getByRole("row", { name: new RegExp(`^\\S* ?${name}\\b`) });
  await expect(row("Me")).toContainText("39.89");
  await expect(row("Me")).toContainText("+6.20");
  await expect(row("Me")).toContainText("€46.09");
  await expect(row("Alex")).toContainText("€39.63");
  await expect(row("Priya")).toContainText("€73.23");
  await expect(row("Jordan")).toContainText("€28.45");
  await expect(split.locator("tfoot")).toContainText("€187.40");
  await expect(page.getByText("(15.5% on top)")).toBeVisible();
  await expect(page.getByLabel("Category")).toHaveValue("food");
  await page.getByLabel("Paid by").selectOption({ label: "Priya" });
  await page.getByLabel("Description").fill("Dinner at Cervejaria Ramiro");
  await expect(page.getByText(/€187\.40 → saved as \$\d+\.\d\d/)).toBeVisible({ timeout: 15_000 });
  await shot(page, "scan-summary");
  const summaryAxe = await new AxeBuilder({ page }).analyze();
  expect(summaryAxe.violations).toEqual([]);

  await page.getByRole("button", { name: "Save cost · update balances" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/costs`, { timeout: 15_000 });
  await expect(page.getByText("Cost saved")).toBeVisible();

  const [cost] = await sql`
    select c.id, c.description, c.amount_orig, c.currency_orig, c.date::text as date,
      c.category, c.split_method, c.receipt_blob, d.image_blob, d.state, t.name as paid_by
    from cost c join receipt_draft d on d.cost_id = c.id join traveler t on t.id = c.paid_by
    where c.trip_id = ${tripId}`;
  expect(cost).toMatchObject({
    description: "Dinner at Cervejaria Ramiro",
    amount_orig: 18740,
    currency_orig: "EUR",
    date: "2026-06-16",
    category: "food",
    split_method: "itemized",
    paid_by: "Priya",
    state: "saved",
  });
  expect(cost.receipt_blob).toBe(cost.image_blob);
  const parts = await sql`
    select t.name, s.amount_orig from cost_share s join traveler t on t.id = s.traveler_id
    where s.cost_id = ${cost.id} order by t.sort_order`;
  expect(parts.map((p) => [p.name, p.amount_orig])).toEqual([
    ["Me", 4609],
    ["Alex", 3963],
    ["Priya", 7323],
    ["Jordan", 2845],
  ]);
});

test("split a scanned receipt another way from Add cost", async ({ page }) => {
  await openCapture(page);
  await choose(page, "dinner.png");
  await page.getByRole("button", { name: "Next: who had what" }).click({ timeout: 15_000 });
  await page.getByRole("link", { name: "Split it another way instead" }).click();
  await expect(page.getByRole("heading", { name: "Add cost" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Description")).toHaveValue("Cervejaria Ramiro");
  await expect(page.getByLabel("Amount")).toHaveValue("187.40");
  await expect(page.getByText("Scanned receipt")).toBeVisible();
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("button", { name: "Save cost" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/costs`, { timeout: 15_000 });
  const [cost] = await sql`
    select c.split_method, c.receipt_blob, d.image_blob from cost c
    join receipt_draft d on d.cost_id = c.id where c.trip_id = ${tripId}`;
  expect(cost.split_method).toBe("equal");
  expect(cost.receipt_blob).toBe(cost.image_blob);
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
