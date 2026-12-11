import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./auth";
import { clearSlow, slowSections } from "./faults";

/** F33 loading states: each screen shows its skeleton, which fits, then the page. */

const sql = neon(process.env.DATABASE_URL!);
let run = "";
let tripId = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  run = `E2E States Loading ${info.project.name} ${Date.now().toString(36)}`;
  const [row] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${run}, ${JSON.stringify([{ name: "Porto, Portugal" }])}::jsonb,
      '2077-04-10', '2077-04-14', 2077, 'UTC')
    returning id`;
  tripId = row.id;
  await sql`insert into traveler (trip_id, name, is_me) values (${tripId}, 'Me', true)`;
});

test.afterEach(async ({ context }) => {
  await clearSlow(context);
  await sql`delete from trip where id = ${tripId}`;
});

async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

const screens = [
  { name: "home", section: "home", path: () => "/" },
  { name: "year", section: "year", path: () => "/year/2077" },
  { name: "itinerary", section: "itinerary", path: () => `/trips/${tripId}` },
  { name: "ideas", section: "ideas", path: () => `/trips/${tripId}/ideas` },
  { name: "costs", section: "costs", path: () => `/trips/${tripId}/costs` },
  { name: "map", section: "map", path: () => `/trips/${tripId}/map` },
];

for (const screen of screens) {
  test(`loading ${screen.name}: skeleton, then the page`, async ({ page, context }) => {
    await slowSections(context, [screen.section]);
    // Don't wait for the load event: the response is still streaming.
    await page.goto(screen.path(), { waitUntil: "commit" });

    const busy = page.locator('[aria-busy="true"]').first();
    await expect(busy).toBeVisible();
    await shot(page, `loading-${screen.name}`);
    // The skeleton never makes the page scroll sideways.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(1);

    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole("heading").first()).toBeVisible();
  });
}
