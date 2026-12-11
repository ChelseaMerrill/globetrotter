import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";
import { clearFailures, failSections } from "./faults";

/** S-Costs, S-Scan and S-Long "124 costs": error, split notes, scan failure, long lists (#27). */
const sql = neon(process.env.DATABASE_URL!);
let tripId = "";
const everyone = ["Me", "Alex", "Priya", "Jordan"];

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E States Costs ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2026-06-01', '2026-06-21', 2026, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  for (const [i, name] of everyone.entries()) {
    await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i})`;
  }
});

test.afterEach(async ({ context }) => {
  await clearFailures(context);
  await sql`delete from trip where id = ${tripId}`;
});

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

/** Nothing on the page scrolls sideways. */
async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("costs and balances fail inline with Retry", async ({ page, context }) => {
  test.setTimeout(60_000);
  await failSections(context, ["costs"]);
  await page.goto(`/trips/${tripId}/costs`);
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load costs" });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(alert).toContainText("Check your connection and try again.");
  // The trip header and sections stay usable.
  await expect(page.getByRole("navigation", { name: "Trip sections" })).toBeVisible();
  await axe(page);
  await shot(page, "costs-error");

  // The connection comes back: Retry loads the section in place.
  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "No costs yet" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(alert).toBeHidden();

  if (test.info().project.name === "phone") {
    await failSections(context, ["costs"]);
    await page.goto(`/trips/${tripId}/costs/balances`);
    const balances = page.getByRole("alert").filter({ hasText: "Couldn’t load balances" });
    await expect(balances).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("link", { name: "Balances" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
});

test("exact amounts and shares say what's left and what a share costs", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`/trips/${tripId}/costs/new`);
  await expect(page.getByRole("heading", { name: "Add cost" })).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Description").fill("Groceries + wine");
  await page.getByLabel("Currency").selectOption("USD");
  await page.getByLabel("Amount").fill("110");

  await page.getByRole("button", { name: "Exact" }).click();
  const exact = page.getByRole("list", { name: "Exact amounts" });
  await exact.getByLabel("Me").fill("40");
  await exact.getByLabel("Alex").fill("30");
  await exact.getByLabel("Priya").fill("25");
  await expect(page.getByText("$15.00 left to assign")).toBeVisible();
  await expect(page.getByText("of $110.00")).toBeVisible();
  await shot(page, "split-exact");
  await exact.getByLabel("Jordan").fill("15");
  await expect(page.getByText("All assigned")).toBeVisible();

  await page.getByLabel("Amount", { exact: true }).fill("490");
  await page.getByRole("button", { name: "Shares" }).click();
  await page.getByRole("button", { name: "More shares for Me" }).click();
  await page.getByRole("button", { name: "More shares for Alex" }).click();
  await page.getByRole("button", { name: "More shares for Jordan" }).click();
  await expect(page.getByText("7 shares · $70.00 per share")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Shares" }).getByRole("listitem").first(),
  ).toContainText("$140.00");
  await axe(page);
  await shot(page, "split-shares");
});

test("the receipt reader can't be reached: try again or enter it by hand", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`/trips/${tripId}/costs/scan`);
  await expect(page.getByRole("heading", { name: "Scan receipt" })).toBeVisible({
    timeout: 15_000,
  });
  // RECEIPT_READER=fake: "unreachable" in the file name stands in for an outage.
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({
    name: "unreachable.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(
    page.getByRole("heading", { name: "Couldn’t reach the receipt reader" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter it by hand" })).toBeVisible();
  await axe(page);
  await shot(page, "scan-unavailable");
});

test("124 costs: day groups and search on phone, the table on laptop", async ({ page }, info) => {
  test.setTimeout(90_000);
  // One statement: 124 costs over 21 days, each split equally four ways.
  await sql`
    with t as (
      select id, sort_order from traveler where trip_id = ${tripId}
    ), c as (
      insert into cost (trip_id, date, description, category, amount_home, home_currency,
        amount_orig, currency_orig, fx_rate, paid_by, split_method)
      select ${tripId}::uuid, date '2026-06-01' + (i % 21),
        (array['Coffee & toast', 'Tram 28 day passes', 'Groceries — Pingo Doce',
          'Pastéis de Belém', 'SIM cards ×4',
          'A very long dinner description at a seafood place by the river'])[1 + i % 6]
          || ' ' || (i + 1),
        (array['food', 'transportation', 'food', 'food', 'misc', 'food'])[1 + i % 6]::cost_category,
        1000 + 4 * i, 'USD'::text, 1000 + 4 * i, 'USD'::text, 1::numeric,
        (select id from t where sort_order = i % 4), 'equal'::split_method
      from generate_series(0, 123) as i
      returning id, amount_home
    )
    insert into cost_share (cost_id, traveler_id, amount_orig, amount_home)
    select c.id, t.id, c.amount_home / 4, c.amount_home / 4 from c cross join t`;
  // Σ (1000 + 4i), i = 0…123
  const total = "$1,545.04";

  await page.goto(`/trips/${tripId}/costs`);
  const summary = page.getByRole("region", { name: "Trip total" });
  await expect(summary).toContainText(total, { timeout: 15_000 });
  await expect(summary).toContainText("124 costs");
  const search = page.getByRole("searchbox", { name: "Search costs" });
  await expect(search).toHaveAttribute("placeholder", "Search 124 costs");
  await noSidewaysScroll(page);

  if (info.project.name === "phone") {
    // Jun 21 has costs 21, 42, 63, 84, 105 (i = 20, 41, 62, 83, 104): newest first.
    const groups = page.getByRole("heading", {
      level: 2,
      name: /^\w{3}, Jun \d+ · \d+ costs? · \$/,
    });
    await expect(groups).toHaveCount(21);
    await expect(groups.first()).toHaveText(/^Sun, Jun 21 · 5 costs · \$/);
    await shot(page, "costs-124");
    await search.fill("pasteis");
    // i % 6 = 3 → 21 matches.
    await expect(page.getByRole("link", { name: /Pastéis de Belém/ })).toHaveCount(21);
    await noSidewaysScroll(page);
  } else {
    const table = page.getByRole("table", { name: "Costs" });
    await expect(table.locator("tbody tr")).toHaveCount(124);
    await expect(table.locator("tfoot")).toContainText("124 costs");
    await expect(table.locator("tfoot")).toContainText(total);
    await shot(page, "costs-124");
    await search.fill("pasteis");
    await expect(table.locator("tbody tr")).toHaveCount(21);
    await expect(table.locator("tfoot")).toContainText("21 of 124 costs");
    await noSidewaysScroll(page);
  }
  await axe(page);
});
