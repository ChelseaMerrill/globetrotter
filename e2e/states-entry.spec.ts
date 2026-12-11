import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";
import { clearFailures, failSections } from "./faults";

/** F33 states for Home and the year view (S-Entry): error with Retry, empty, offline. */

const sql = neon(process.env.DATABASE_URL!);
const iso = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
// Far-future years that hold only this spec's trips. One per project.
const yearFor = (project: string) => (project === "phone" ? 2077 : 2078);
const EMPTY_YEAR = 2079;
let run = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  run = `E2E States Entry ${info.project.name} ${Date.now().toString(36)}`;
  const y = yearFor(info.project.name);
  const trips = [
    { title: `${run} Soon`, start: iso(9), end: iso(12), year: Number(iso(9).slice(0, 4)) },
    { title: `${run} Past`, start: "2024-05-02", end: "2024-05-06", year: 2024 },
    { title: `${run} Far`, start: `${y}-04-10`, end: `${y}-04-14`, year: y },
  ];
  for (const t of trips) {
    const [row] = await sql`
      insert into trip (title, destinations, start_date, end_date, year, time_zone)
      values (${t.title}, ${JSON.stringify([{ name: "Porto, Portugal" }])}::jsonb,
        ${t.start}, ${t.end}, ${t.year}, 'UTC')
      returning id`;
    await sql`insert into traveler (trip_id, name, is_me) values (${row.id}, 'Me', true)`;
  }
});

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
  await clearFailures(context);
  await sql`delete from trip where title like ${`${run}%`}`;
});

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .exclude(".pstamp") // decorative, aria-hidden
    .exclude("nextjs-portal") // the dev overlay's issue badge
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

const card = (page: Page, name: string) =>
  page.getByRole("link", { name: new RegExp(`${run} ${name}`) });

test("Home: a load error shows inline with Retry, under the header", async ({
  page,
  context,
}, info) => {
  await failSections(context, ["home"]);
  await page.goto("/");
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load your trips" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Check your connection and try again.");
  // The header and year tabs stay, so the rest of the app is still reachable.
  await expect(page.getByRole("navigation", { name: "Years" })).toBeVisible();
  if (info.project.name === "phone") {
    // The floating New trip button stays too (S-Entry · Home error).
    await expect(page.getByRole("link", { name: "New trip" })).toBeVisible();
  }
  await shot(page, "home-error");
  await expectAccessible(page);

  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toBeHidden({ timeout: 20_000 }); // a fresh server render, slow on a busy dev server
  await expect(card(page, "Soon")).toBeVisible();
});

test("Year: a load error shows inline with Retry, under the year", async ({
  page,
  context,
}, info) => {
  const y = yearFor(info.project.name);
  await failSections(context, ["year"]);
  await page.goto(`/year/${y}`);
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load your trips" });
  await expect(alert).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: String(y) })).toBeVisible();
  await shot(page, "year-error");
  await expectAccessible(page);

  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toBeHidden({ timeout: 20_000 });
  await expect(card(page, "Far")).toBeVisible();
});

test("Year: no trips yet offers a new trip in that year", async ({ page }) => {
  await page.goto(`/year/${EMPTY_YEAR}`);
  await expect(page.getByRole("heading", { level: 1, name: String(EMPTY_YEAR) })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: `Nothing planned for ${EMPTY_YEAR}` }),
  ).toBeVisible();
  await expect(page.getByText("A blank page. Start a trip with dates")).toBeVisible();
  const action = page.getByRole("link", { name: `New trip in ${EMPTY_YEAR}` });
  await expect(action).toHaveCount(1);
  await expect(action).toHaveAttribute("href", `/trips/new?year=${EMPTY_YEAR}`);
  await shot(page, "year-empty");
  await expectAccessible(page);
});

test("Home offline: says which trips are saved, and New trip waits for a connection", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(card(page, "Soon")).toBeVisible();
  await expect(page.getByText("saved offline")).toHaveCount(0);

  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "offline" })).toBeVisible();
  await expect(card(page, "Soon")).toContainText("· saved offline");
  await expect(page.getByText(/past trips aren’t saved offline\./i)).toBeVisible();
  await expect(
    page.getByRole("link", { name: /New trip · needs a connection/ }).filter({ visible: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await shot(page, "home-offline");
  await expectAccessible(page);

  await context.setOffline(false);
  await expect(page.getByText(/aren’t saved offline/)).toBeHidden();
  await expect(card(page, "Soon")).not.toContainText("saved offline");
});
