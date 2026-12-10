import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
const iso = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

let run = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  run = `E2E Home ${info.project.name} ${Date.now().toString(36)}`;
  const trips = [
    { title: `${run} Now`, start: iso(-1), end: iso(2), year: Number(iso(-1).slice(0, 4)) },
    { title: `${run} Soon`, start: iso(10), end: iso(12), year: Number(iso(10).slice(0, 4)) },
    { title: `${run} Past`, start: "2025-03-28", end: "2025-04-06", year: 2025 },
    { title: `${run} Someday`, start: null, end: null, year: 2028 },
  ];
  for (const t of trips) {
    const [row] = await sql`
      insert into trip (title, destinations, start_date, end_date, year, time_zone)
      values (${t.title}, ${JSON.stringify([{ name: "Kyoto, Japan" }])}::jsonb, ${t.start}, ${t.end}, ${t.year}, 'UTC')
      returning id`;
    await sql`insert into traveler (trip_id, name, is_me) values (${row.id}, 'Me', true)`;
  }
});

test.afterEach(async () => {
  await sql`delete from trip where title like ${`${run}%`}`;
});

const card = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("link", { name: new RegExp(`${run} ${name}`) });

test("cards are grouped and ordered with their status", async ({ page }, info) => {
  await page.goto("/");
  const comingUp = page.getByRole("region", { name: "Coming up" });
  const ours = comingUp.getByRole("link", { name: new RegExp(run) });
  await expect(ours).toHaveCount(2);
  await expect(ours.nth(0)).toContainText(`${run} Now`);
  await expect(ours.nth(0)).toContainText("Day 2 of 4");
  await expect(ours.nth(1)).toContainText(`${run} Soon`);
  await expect(ours.nth(1)).toContainText("In 10 days");

  const someday = page.getByRole("region", { name: "Someday" });
  await expect(someday.getByRole("link", { name: new RegExp(`${run} Someday`) })).toContainText(
    "No dates yet · filed under 2028",
  );

  const past = page.getByRole("region", { name: "Past trips" });
  if (info.project.name === "laptop") {
    await expect(past.getByRole("link", { name: new RegExp(`${run} Past`) })).toContainText("Past");
  } else {
    await expect(past).toBeHidden(); // phone shows past trips as passport stamps
  }
  await expect(
    page
      .getByRole("region", { name: "Passport" })
      .getByRole("link", { name: new RegExp(`${run} Past`) }),
  ).toBeVisible();
});

test("a card opens its trip", async ({ page }) => {
  await page.goto("/");
  await card(page, "Soon").click();
  await expect(page.getByRole("heading", { level: 1, name: `${run} Soon` })).toBeVisible();
});

test("New trip is one tap away", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New trip" }).filter({ visible: true }).click();
  await expect(page).toHaveURL("/trips/new");
});

test("home has no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/");
  await expect(card(page, "Now")).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .exclude(".pstamp") // decorative, aria-hidden; the link around it carries the name
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
