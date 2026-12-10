import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
// Far-future years hold only test trips, so totals are exact. One per project.
const yearFor = (project: string) => (project === "phone" ? 2091 : 2092);
let run = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const y = yearFor(info.project.name);
  run = `E2E Year ${info.project.name} ${Date.now().toString(36)}`;
  const trips: [string, string | null, string | null][] = [
    ["Autumn", `${y}-10-02`, `${y}-10-05`],
    ["June B", `${y}-06-20`, `${y}-07-02`],
    ["Someday", null, null],
    ["June A", `${y}-06-12`, `${y}-06-21`],
  ];
  for (const [name, start, end] of trips) {
    const [trip] = await sql`
      insert into trip (title, start_date, end_date, year, time_zone)
      values (${`${run} ${name}`}, ${start}, ${end}, ${y}, 'UTC') returning id`;
    const [me] = await sql`
      insert into traveler (trip_id, name, is_me) values (${trip.id}, 'Me', true) returning id`;
    if (name === "June A") {
      await sql`
        insert into cost (trip_id, date, description, category, amount_home, home_currency,
          amount_orig, currency_orig, fx_rate, paid_by, split_method)
        values (${trip.id}, ${start}, 'Apartment', 'accommodations', 193716, 'USD',
          193716, 'USD', 1, ${me.id}, 'equal')`;
    }
  }
});

test.afterEach(async () => {
  await sql`delete from trip where title like ${`${run}%`}`;
});

test("summary, months in date order, then Someday", async ({ page }, info) => {
  const y = yearFor(info.project.name);
  await page.goto(`/year/${y}`);
  await expect(page.getByRole("heading", { level: 1, name: String(y) })).toBeVisible();
  // 10 + 13 + 4 days. The symbol follows the home currency, which the settings test changes briefly.
  await expect(page.getByText(/^4 trips · 27 days · .1,937 logged$/)).toBeVisible();

  const sections = page.getByRole("main").getByRole("region");
  await expect(sections).toHaveText([/^June/, /^October/, /^Someday/]);
  const june = page.getByRole("region", { name: "June" }).getByRole("link");
  await expect(june).toHaveText([new RegExp(`${run} June A`), new RegExp(`${run} June B`)]);
  await expect(page.getByRole("region", { name: "Someday" })).toContainText(
    `No dates yet · filed under ${y}`,
  );
});

test("New trip in the year pre-fills it and Close comes back", async ({ page }, info) => {
  const y = yearFor(info.project.name);
  await page.goto(`/year/${y}`);
  await page
    .getByRole("link", { name: `New trip in ${y}` })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/trips/new?year=${y}`);
  await page.getByRole("button", { name: "No dates yet" }).click();
  await expect(page.getByLabel("File it under")).toHaveValue(String(y));
  await page.getByRole("link", { name: "Close" }).click();
  await expect(page).toHaveURL(`/year/${y}`);
});

test("a year with no trips says so", async ({ page }) => {
  await page.goto("/year/2093");
  await expect(page.getByRole("heading", { name: "Nothing planned for 2093" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New trip in 2093" })).toHaveAttribute(
    "href",
    "/trips/new?year=2093",
  );
});

test("year view has no WCAG A/AA violations", async ({ page }, info) => {
  await page.goto(`/year/${yearFor(info.project.name)}`);
  await expect(page.getByRole("region", { name: "June" })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .exclude(".pstamp")
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
