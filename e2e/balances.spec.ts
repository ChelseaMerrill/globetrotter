import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
let tripId = "";
const ids: Record<string, string> = {};
const everyone = ["Me", "Alex", "Priya", "Jordan"];

// Me paid $400 for all four: Alex, Priya and Jordan each owe Me $100.
test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Balances ${info.project.name} ${Date.now().toString(36)}`},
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
  const [cost] = await sql`
    insert into cost (trip_id, date, description, category, amount_home, home_currency,
      amount_orig, currency_orig, fx_rate, paid_by, split_method)
    values (${tripId}, '2026-06-13', 'Lisbon apartment', 'accommodations', 40000, 'USD',
      40000, 'USD', '1', ${ids.Me}, 'equal') returning id`;
  for (const name of everyone) {
    await sql`insert into cost_share (cost_id, traveler_id, amount_orig, amount_home)
      values (${cost.id}, ${ids[name]}, 10000, 10000)`;
  }
});

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

const debt = (page: Page, from: string) =>
  page.getByRole("button", { name: `Record a payment from ${from} to Me` });

async function openBalances(page: Page, phone: boolean) {
  await page.goto(`/trips/${tripId}/costs`);
  if (phone) {
    const view = page.getByRole("navigation", { name: "Costs view" });
    await expect(view.getByRole("link", { name: /Balances 3 to settle/ })).toBeVisible();
    await view.getByRole("link", { name: /Balances/ }).click();
    await expect(page).toHaveURL(`/trips/${tripId}/costs/balances`, { timeout: 15_000 });
  } else {
    // Laptop: Balances sit beside the table.
    await expect(page.getByRole("heading", { name: "Balances", exact: true })).toBeVisible();
    await expect(page.getByRole("complementary").getByText("3 to settle")).toBeVisible();
  }
}

test("Flow 7: settle up", async ({ page }, info) => {
  const phone = info.project.name === "phone";
  await openBalances(page, phone);

  const net = page.getByRole("region", { name: phone ? "Net balances" : "Balances" });
  await expect(net.getByRole("listitem")).toHaveText([
    /Me\s*gets back\s*\+\$300\.00/,
    /Alex\s*owes\s*−\$100\.00/,
    /Priya\s*owes\s*−\$100\.00/,
    /Jordan\s*owes\s*−\$100\.00/,
  ]);
  const owes = page.getByRole("region", { name: "Who owes whom" });
  await expect(owes).toContainText("3 payments settle it");
  await shot(page, "start");
  await expect(owes.getByRole("listitem").first()).toContainText("Alex owes Me$100.00");

  // Record "Alex paid Me $60": partly settles.
  await debt(page, "Alex").click();
  const sheet = page.getByRole("dialog", { name: "Record a payment" });
  await expect(sheet.getByLabel("Who paid")).toHaveValue(ids.Alex);
  await expect(sheet.getByLabel("Who they paid")).toHaveValue(ids.Me);
  await expect(sheet).toContainText("Alex owes Me $100.00");
  await sheet.getByLabel("Amount").fill("60");
  await expect(sheet.getByRole("status")).toContainText("Alex will still owe $40.00 after this.");
  await shot(page, "sheet");
  await sheet.getByRole("button", { name: "Record $60.00" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole("status").filter({ hasText: "Payment recorded · Alex paid Me $60.00" }),
  ).toBeVisible();
  await expect(owes.getByRole("listitem").first()).toContainText("Alex owes Me$40.00");
  const history = page.getByRole("list", { name: "Payment history" });
  await expect(history.getByRole("listitem")).toHaveCount(1);
  await expect(history).toContainText(/Alex paid Me · \w{3} \d+\$60\.00/);

  // Edit it to the full amount.
  await history.getByRole("button").first().click();
  const edit = page.getByRole("dialog", { name: "Edit payment" });
  await expect(edit.getByLabel("Amount")).toHaveValue("60.00");
  await edit.getByRole("button", { name: "Pay full $100.00" }).click();
  await expect(edit.getByRole("status")).toContainText("That settles Alex with Me.");
  await edit.getByRole("button", { name: "Save payment" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Payment saved" })).toBeVisible();
  await expect(owes).toContainText("2 payments settle it");

  // Priya and Jordan pay in full: everyone's square.
  for (const name of ["Priya", "Jordan"]) {
    await debt(page, name).click();
    const s = page.getByRole("dialog", { name: "Record a payment" });
    await s.getByRole("button", { name: "Pay full $100.00" }).click();
    await s.getByRole("button", { name: "Record $100.00" }).click();
    await expect(s).toBeHidden();
  }
  const settled = page.getByRole("region", { name: "Everyone’s square" });
  await expect(settled).toBeVisible();
  await expect(settled).toContainText("All balances are at $0.00");
  await shot(page, "settled");
  await expect(owes).toBeHidden();
  await expect(net.getByRole("listitem").first()).toContainText("settled");
  if (phone) {
    await expect(
      page.getByRole("navigation", { name: "Costs view" }).getByText("to settle"),
    ).toBeHidden();
  }
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

  // Delete a payment: not settled any more.
  await history.getByRole("button", { name: /Jordan paid Me/ }).click();
  const del = page.getByRole("dialog", { name: "Edit payment" });
  await del.getByRole("button", { name: "Delete payment" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete Jordan’s payment?" });
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(del).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Payment deleted" })).toBeVisible();
  await expect(settled).toBeHidden();
  await expect(owes.getByRole("listitem")).toHaveText([/Jordan owes Me\s*\$100\.00/]);
  const rows = await sql`select count(*)::int as n from payment where trip_id = ${tripId}`;
  expect(rows[0].n).toBe(2);
});

test("payment validation", async ({ page }, info) => {
  await openBalances(page, info.project.name === "phone");
  await debt(page, "Priya").click();
  const sheet = page.getByRole("dialog", { name: "Record a payment" });
  await sheet.getByLabel("Who they paid").selectOption({ label: "Priya" });
  await sheet.getByRole("button", { name: "Record payment" }).click();
  await expect(sheet.getByText("Pick two different people.")).toBeVisible();
  await expect(sheet.getByText("Enter the amount paid.")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
});
