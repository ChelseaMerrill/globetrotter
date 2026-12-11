import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
let tripId = "";
const ids: Record<string, string> = {};

type Seed = {
  description: string;
  date: string;
  category: string;
  amount: number;
  paidBy: string;
  method?: string;
  receipt?: string;
  /** Equal parts for these people unless `parts` is given. */
  forNames: string[];
  parts?: number[];
};

async function addCost(c: Seed) {
  const [row] = await sql`
    insert into cost (trip_id, date, description, category, amount_home, home_currency,
      amount_orig, currency_orig, fx_rate, paid_by, split_method, receipt_blob)
    values (${tripId}, ${c.date}, ${c.description}, ${c.category}, ${c.amount}, 'USD',
      ${c.amount}, 'USD', '1', ${ids[c.paidBy]}, ${c.method ?? "equal"}, ${c.receipt ?? null})
    returning id`;
  const n = c.forNames.length;
  const parts =
    c.parts ?? c.forNames.map((_, i) => Math.floor(c.amount / n) + (i < c.amount % n ? 1 : 0));
  for (const [i, name] of c.forNames.entries()) {
    await sql`insert into cost_share (cost_id, traveler_id, amount_orig, amount_home)
      values (${row.id}, ${ids[name]}, ${parts[i]}, ${parts[i]})`;
  }
  return row.id as string;
}

const everyone = ["Me", "Alex", "Priya", "Jordan"];

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Table ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2026-06-12', '2026-06-21', 2026, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  for (const [i, name] of everyone.entries()) {
    const [t] = await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i}) returning id`;
    ids[name] = t.id;
  }
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

async function seedFour() {
  await addCost({
    description: "Lisbon apartment",
    date: "2026-06-13",
    category: "accommodations",
    amount: 134540,
    paidBy: "Me",
    forNames: everyone,
  });
  await addCost({
    description: "Sintra day tour",
    date: "2026-06-15",
    category: "tours",
    amount: 28210,
    paidBy: "Alex",
    forNames: ["Me", "Alex", "Priya"],
  });
  await addCost({
    description: "Dinner at Cervejaria Ramiro",
    date: "2026-06-16",
    category: "food",
    amount: 20333,
    paidBy: "Priya",
    method: "itemized",
    receipt: `trips/${tripId}/receipts/receipt.png`,
    forNames: everyone,
    parts: [6000, 5000, 5333, 4000],
  });
  await addCost({
    description: "Train to Porto",
    date: "2026-06-17",
    category: "transportation",
    amount: 10633,
    paidBy: "Jordan",
    forNames: everyone,
  });
}

const usd = (m: number) => `$${(m / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

function lists(page: Page) {
  return {
    cards: page.getByRole("list", { name: "Costs" }).getByRole("listitem"),
    rows: page.getByRole("table", { name: "Costs" }).locator("tbody tr"),
  };
}

test("totals, shares, cards or table, filters and sort", async ({ page }, info) => {
  await seedFour();
  await page.goto(`/trips/${tripId}/costs`);
  const phone = info.project.name === "phone";

  const summary = page.getByRole("region", { name: "Trip total" });
  await expect(summary).toContainText("$1,937.16");
  await expect(summary).toContainText("4 costs");
  await expect(summary).toContainText("all in USD");
  await expect(summary.getByRole("img")).toHaveAttribute(
    "aria-label",
    "Accommodations 69%, Tours 15%, Food 10%, Transportation 5%",
  );
  await expect(summary.getByRole("list", { name: "By category" }).getByRole("listitem")).toHaveText(
    [/Accommodations\s*\$1,345/, /Tours\s*\$282/, /Food\s*\$203/, /Transportation\s*\$106/],
  );

  // Each person's share: equal parts, plus the itemized dinner's own parts.
  const share: Record<string, number> = {
    Me: 33635 + 9404 + 6000 + 2659,
    Alex: 33635 + 9403 + 5000 + 2658,
    Priya: 33635 + 9403 + 5333 + 2658,
    Jordan: 33635 + 4000 + 2658,
  };
  const shares = phone
    ? summary.getByRole("list", { name: "Shares" })
    : page.getByRole("list", { name: "Each person’s share" });
  await expect(shares).toBeVisible();
  for (const [name, amount] of Object.entries(share)) {
    await expect(shares).toContainText(phone ? `${name}: ${usd(amount)}` : `${name}${usd(amount)}`);
  }

  const { cards, rows } = lists(page);
  const list = phone ? cards : rows;
  if (phone) {
    await expect(cards).toHaveCount(4);
    await expect(cards.first()).toContainText("Train to Porto");
    await expect(cards.first()).toContainText("Jordan paid");
    await expect(cards.first()).toContainText("$26.58 each");
    await expect(cards.nth(1)).toContainText("Itemized");
    await expect(cards.nth(1)).toContainText("Receipt");
    await expect(page.getByRole("table", { name: "Costs" })).toBeHidden();
  } else {
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText("Jun 17");
    await expect(rows.first()).toContainText("$26.58");
    await expect(rows.nth(1)).toContainText("Itemized");
    await expect(
      rows.nth(1).getByRole("link", { name: "View receipt for Dinner at Cervejaria Ramiro" }),
    ).toBeVisible();
    const foot = page.getByRole("table", { name: "Costs" }).locator("tfoot");
    await expect(foot).toContainText("4 costs");
    await expect(foot).toContainText("$1,937.16");
    await expect(page.getByRole("list", { name: "Costs" })).toBeHidden();
  }

  // Filter by category, then by person (paid or shared).
  await page.getByLabel("Filter by category").selectOption({ label: "Food" });
  await expect(list).toHaveCount(1);
  await expect(list).toContainText("Dinner at Cervejaria Ramiro");
  await page.getByLabel("Filter by category").selectOption({ label: "All categories" });
  await page.getByLabel("Filter by person").selectOption({ label: "Jordan" });
  await expect(list).toHaveCount(3);
  await expect(page.getByRole("status").filter({ hasText: "3 of 4 costs shown" })).toBeAttached();
  await page.getByLabel("Filter by category").selectOption({ label: "Tours" });
  await expect(page.getByText("No costs match")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(list).toHaveCount(4);

  // Sort.
  await page.getByLabel("Sort costs").selectOption({ label: "Largest first" });
  await expect(list.first()).toContainText("Lisbon apartment");
  await page.getByLabel("Sort costs").selectOption({ label: "Oldest first" });
  await expect(list.last()).toContainText("Train to Porto");

  // Open a cost to edit it.
  await list.first().getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Edit cost" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Description")).toHaveValue("Lisbon apartment");
});

test("a long trip: search, and day groups on phone", async ({ page }, info) => {
  const words = ["Coffee", "Tram", "Groceries", "Museum", "Pastéis", "Dinner"];
  for (let i = 0; i < 30; i++) {
    await addCost({
      description: `${words[i % words.length]} ${i + 1}`,
      date: `2026-06-${String(12 + (i % 5)).padStart(2, "0")}`,
      category: i % 2 ? "food" : "transportation",
      amount: 1000 + i,
      paidBy: everyone[i % 4],
      forNames: everyone,
    });
  }
  await page.goto(`/trips/${tripId}/costs`);
  const search = page.getByRole("searchbox", { name: "Search costs" });
  await expect(search).toHaveAttribute("placeholder", "Search 30 costs");

  if (info.project.name === "phone") {
    await expect(page.getByRole("heading", { name: /^Tue, Jun 16 · 6 costs · \$/ })).toBeVisible();
    await search.fill("pasteis");
    await expect(page.getByRole("link", { name: /Pastéis/ })).toHaveCount(5);
  } else {
    await search.fill("pasteis");
    const table = page.getByRole("table", { name: "Costs" });
    await expect(table.locator("tbody tr")).toHaveCount(5);
    await expect(table.locator("tfoot")).toContainText("5 of 30 costs");
  }
});

test("costs tab has no WCAG A/AA violations", async ({ page }, info) => {
  await seedFour();
  await page.goto(`/trips/${tripId}/costs`);
  await expect(page.getByRole("region", { name: "Trip total" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${info.project.name}.png`, fullPage: true });
  }
});
