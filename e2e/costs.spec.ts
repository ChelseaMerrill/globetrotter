import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
let tripId = "";
const ids: Record<string, string> = {};

// A past trip, so costs use published exchange rates (no estimates).
test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Costs ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2026-06-12', '2026-06-21', 2026, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  for (const [i, name] of ["Me", "Alex", "Priya", "Jordan"].entries()) {
    const [t] = await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i}) returning id`;
    ids[name] = t.id;
  }
  const [item] = await sql`
    insert into itinerary_item (trip_id, title, category, start_date, end_date, start_time,
      end_time, time_zone)
    values (${tripId}, 'Sintra day tour', 'tour', '2026-06-15', '2026-06-15', '09:00', '17:00',
      'Europe/Lisbon') returning id`;
  ids.item = item.id;
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

/** Phone cards or laptop table rows, whichever is showing. */
const costRows = (page: Page) =>
  page
    .getByRole("list", { name: "Costs" })
    .getByRole("listitem")
    .or(page.getByRole("table", { name: "Costs" }).locator("tbody tr"))
    .filter({ visible: true });

async function shares(costId: string) {
  return sql`
    select t.name, s.amount_orig, s.amount_home, s.shares from cost_share s
    join traveler t on t.id = s.traveler_id where s.cost_id = ${costId} order by t.sort_order`;
}

test("add a foreign cost split equally, linked to an item; then edit to exact", async ({
  page,
}) => {
  await page.goto(`/trips/${tripId}/costs`);
  await expect(page.getByRole("heading", { name: "No costs yet" })).toBeVisible();
  await page.getByRole("link", { name: "Add a cost" }).click();
  // First visit compiles the page in dev; allow for a busy machine.
  await expect(page.getByRole("heading", { name: "Add cost" })).toBeVisible({ timeout: 15_000 });

  // Nothing filled in: each problem is named.
  await page.getByRole("button", { name: "Save cost" }).click();
  await expect(page.getByText("Say what it was for")).toBeVisible();
  await expect(page.getByText("Enter the amount paid.")).toBeVisible();
  await expect(page.getByText("Pick a category.")).toBeVisible();

  await page.getByLabel("Description").fill("Sintra day tour");
  await page.getByLabel("Currency").selectOption("EUR");
  await page.getByLabel("Amount").fill("260.00");
  await page.getByLabel("Date").fill("2026-06-15");
  await expect(page.getByText(/^≈ \$[\d,.]+ at Jun 15 rate · 1 € = \$\d\.\d+$/)).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Tours" }).click();
  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.getByRole("button", { name: "Alex" }).click();
  await expect(paidBy.getByRole("button", { name: "Alex" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("group", { name: "For" }).getByRole("button", { name: "Jordan" }).click();
  await expect(page.getByText("3 people")).toBeVisible();
  await expect(page.getByText(/^€86\.67 · \$[\d.]+ each$/)).toBeVisible();
  await page
    .getByLabel(/Linked itinerary item/)
    .selectOption({ label: "Sintra day tour · Jun 15" });
  await page.getByRole("button", { name: "Save cost" }).click();

  await expect(page).toHaveURL(`/trips/${tripId}/costs`, { timeout: 15_000 });
  await expect(page.getByRole("status").filter({ hasText: "Cost saved" })).toBeVisible();
  await expect(costRows(page)).toHaveCount(1);
  await expect(costRows(page)).toContainText("Sintra day tour");
  await expect(costRows(page)).toContainText("Alex");

  const [cost] = await sql`select * from cost where trip_id = ${tripId}`;
  expect(cost).toMatchObject({
    amount_orig: 26000,
    currency_orig: "EUR",
    home_currency: "USD",
    paid_by: ids.Alex,
    split_method: "equal",
    item_id: ids.item,
  });
  // Home amount is the EUR total at the stored rate; each part keeps both currencies.
  expect(cost.amount_home).toBe(Math.round(26000 * Number(cost.fx_rate)));
  let parts = await shares(cost.id);
  expect(parts.map((p) => [p.name, p.amount_orig])).toEqual([
    ["Me", 8667],
    ["Alex", 8667],
    ["Priya", 8666],
  ]);
  expect(parts.reduce((a, p) => a + p.amount_home, 0)).toBe(cost.amount_home);

  // The item shows its cost (Flow 4).
  await page.goto(`/trips/${tripId}?day=2026-06-15`);
  await page
    .getByRole("button", { name: /^Sintra day tour/ })
    .filter({ visible: true })
    .click();
  await expect(
    page
      .getByRole("dialog", { name: "Sintra day tour", exact: true })
      .getByRole("link", { name: /paid by Alex · split 3 ways/ }),
  ).toBeVisible();

  // Edit: exact amounts must add up.
  await page.goto(`/trips/${tripId}/costs/${cost.id}`);
  await expect(page.getByRole("heading", { name: "Edit cost" })).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("260.00");
  await page.getByRole("button", { name: "Exact" }).click();
  const exact = page.getByRole("list", { name: "Exact amounts" });
  await exact.getByLabel("Me").fill("100");
  await exact.getByLabel("Alex").fill("100");
  await exact.getByLabel("Priya").fill("50");
  await expect(page.getByText("€10.00 left to assign")).toBeVisible();
  await page.getByRole("button", { name: "Save cost" }).click();
  await expect(page.getByText("The amounts add up to less than the total.")).toBeVisible();
  await exact.getByLabel("Priya").fill("60");
  await expect(page.getByText("All assigned")).toBeVisible();
  await page.getByRole("button", { name: "Save cost" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  parts = await shares(cost.id);
  expect(parts.map((p) => p.amount_orig)).toEqual([10000, 10000, 6000]);
});

test("shares, a receipt photo, and delete", async ({ page }) => {
  await page.goto(`/trips/${tripId}/costs/new`);
  await page.getByLabel("Description").fill("Groceries");
  await page.getByLabel("Currency").selectOption("USD");
  await page.getByLabel("Amount").fill("90");
  await page.getByLabel("Date").fill("2026-06-14");
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("button", { name: "Shares" }).click();
  await page.getByRole("button", { name: "More shares for Me" }).click();
  const list = page.getByRole("list", { name: "Shares" });
  await expect(list.getByRole("listitem").first()).toContainText("$36.00");
  await expect(list.getByRole("listitem").nth(1)).toContainText("$18.00");

  // A receipt photo (1×1 PNG), shrunk in the browser before upload.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.getByText("Add photo").click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "receipt.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(page.getByText("New photo")).toBeVisible();
  await page.getByRole("button", { name: "Save cost" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cost saved" })).toBeVisible();
  await expect(
    costRows(page)
      .getByText("Receipt")
      .or(costRows(page).getByRole("link", { name: "View receipt for Groceries" })),
  ).toBeVisible();

  const [cost] = await sql`select * from cost where trip_id = ${tripId}`;
  expect(cost.split_method).toBe("shares");
  expect(cost.receipt_blob).toMatch(/^trips\/.+\/receipts\//);
  const parts = await shares(cost.id);
  expect(parts.map((p) => [p.amount_home, p.shares])).toEqual([
    [3600, 2],
    [1800, 1],
    [1800, 1],
    [1800, 1],
  ]);

  await costRows(page).getByRole("link").first().click();
  await expect(page.getByText("Saved photo")).toBeVisible();
  await page.getByRole("button", { name: "Delete cost" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete Groceries?" });
  await expect(confirm).toContainText("balance changes");
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cost deleted" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No costs yet" })).toBeVisible();
  const left = await sql`select count(*)::int as n from cost where trip_id = ${tripId}`;
  expect(left[0].n).toBe(0);
});

test("add cost has no WCAG A/AA violations", async ({ page }) => {
  await page.goto(`/trips/${tripId}/costs/new?item=${ids.item}`);
  await expect(page.getByLabel(/Linked itinerary item/)).toHaveValue(ids.item);
  await expect(page.getByLabel("Date")).toHaveValue("2026-06-15");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
