import { neon } from "@neondatabase/serverless";
import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";
import { clearFailures, failSections } from "./faults";

/** S-Itinerary and S-Long (3-week trip): the itinerary's empty, error, offline and long states. */

const sql = neon(process.env.DATABASE_URL!);
const tripIds: string[] = [];

async function makeTrip(name: string, start: string, end: string, zone = "Europe/Lisbon") {
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E States ${name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      ${start}, ${end}, ${Number(start.slice(0, 4))}, ${zone})
    returning id`;
  tripIds.push(trip.id);
  await sql`insert into traveler (trip_id, name, is_me) values (${trip.id}, 'Me', true)`;
  return trip.id as string;
}

type Item = {
  title: string;
  category: string;
  start: string;
  end?: string;
  from?: string;
  to?: string;
  zone?: string;
  endZone?: string;
  allDay?: boolean;
};

async function addItems(tripId: string, items: Item[], zone = "Europe/Lisbon") {
  for (const i of items) {
    await sql`
      insert into itinerary_item (trip_id, title, category, start_date, end_date, start_time,
        end_time, all_day, time_zone, end_time_zone)
      values (${tripId}, ${i.title}, ${i.category}, ${i.start}, ${i.end ?? i.start},
        ${i.from ?? null}, ${i.to ?? null}, ${i.allDay ?? false}, ${i.zone ?? zone},
        ${i.endZone ?? null})`;
  }
}

const PORTUGAL: Item[] = [
  {
    title: "TAP TP 210 · JFK → LIS",
    category: "transport",
    start: "2027-06-12",
    end: "2027-06-13",
    from: "19:40",
    to: "07:35",
    zone: "America/New_York",
    endZone: "Europe/Lisbon",
  },
  { title: "Belém Tower", category: "sight", start: "2027-06-14", from: "10:00", to: "11:30" },
  { title: "Time Out Market", category: "food", start: "2027-06-14", from: "13:00", to: "14:30" },
];

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test.afterEach(async () => {
  while (tripIds.length) await sql`delete from trip where id = ${tripIds.pop()!}`;
});

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

/** Nothing on the page runs off its right edge. */
async function expectNoSideways(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

const plans = (page: Page | Locator, day: string) =>
  page.getByRole("list", { name: `Plans for ${day}` });

test("error: the plans couldn't load, Retry brings them back", async ({ page, context }) => {
  const id = await makeTrip("Error", "2027-06-12", "2027-06-21");
  await addItems(id, PORTUGAL);
  await failSections(context, ["itinerary"]);

  await page.goto(`/trips/${id}?day=2027-06-14`);
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load Monday’s plans" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Check your connection and try again.");
  // The trip header and tabs stay; only the plans failed.
  await expect(page.getByRole("heading", { name: /^E2E States Error/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Itinerary" }).first()).toBeVisible();
  await shot(page, "itinerary-error");
  await expectNoViolations(page);

  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByText("Belém Tower").filter({ visible: true }).first()).toBeVisible();
});

test("error without a chosen day names no day", async ({ page, context }) => {
  const id = await makeTrip("Error", "2027-06-12", "2027-06-21");
  await failSections(context, ["itinerary"]);
  await page.goto(`/trips/${id}`);
  await expect(
    page.getByRole("alert").filter({ hasText: "Couldn’t load your plans" }),
  ).toBeVisible();
});

test("empty: the days are there, with what to do", async ({ page }, info) => {
  const id = await makeTrip("Empty", "2027-06-12", "2027-06-21");
  await sql`
    insert into idea (trip_id, name, category, status)
    values (${id}, 'Pastéis de Belém', 'food', 'idea'), (${id}, 'Tram 28', 'transport', 'idea')`;
  await page.goto(`/trips/${id}`);
  await expect(page.getByRole("heading", { name: "No plans yet" })).toBeVisible();
  await expect(
    page.getByText("You’ve saved 2 ideas. Schedule a few to start building your days."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Schedule an idea" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Or add an item" })).toBeVisible();

  if (info.project.name === "phone") {
    // The day strip stays, so the add sheet opens on the day picked.
    const days = page.getByRole("group", { name: "Trip days" }).getByRole("button");
    await expect(days).toHaveCount(10);
    await page.getByRole("button", { name: "Mon, Jun 14" }).click();
    await page.getByRole("button", { name: "Or add an item" }).click();
    await expect(page.getByRole("dialog", { name: "Add to Mon, Jun 14" })).toBeVisible();
    await page.keyboard.press("Escape");
  } else {
    await expect(page.getByRole("group", { name: "Trip days" })).toBeHidden();
  }
  await shot(page, "itinerary-empty");
  await expectNoViolations(page);
});

test("offline: read only, details still open", async ({ page, context }) => {
  const id = await makeTrip("Offline", "2027-06-12", "2027-06-21");
  await addItems(id, PORTUGAL);
  await page.goto(`/trips/${id}?day=2027-06-14`);
  await expect(page.getByText("Belém Tower").filter({ visible: true }).first()).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "You’re offline" })).toBeVisible();
  const add = page
    .getByRole("button", { name: /^Add (itinerary )?item/ })
    .filter({ visible: true });
  await expect(add).toBeDisabled();
  await shot(page, "itinerary-offline");

  await page
    .getByRole("button", { name: /^Belém Tower/ })
    .filter({ visible: true })
    .click();
  const detail = page.getByRole("dialog", { name: "Belém Tower", exact: true });
  await expect(detail.getByText("needs a connection. Your tickets")).toBeVisible();
  await expect(detail.getByRole("button", { name: "Edit · needs a connection" })).toBeDisabled();
  await shot(page, "itinerary-offline-detail");
  await context.setOffline(false);
});

test("time zone changes mid-trip are named", async ({ page }, info) => {
  const id = await makeTrip("Zones", "2027-06-12", "2027-06-21");
  await addItems(id, PORTUGAL);
  await page.goto(`/trips/${id}?day=2027-06-12`);
  if (info.project.name === "phone") {
    await expect(
      page.getByText("New York time (EDT) today · Lisbon (WEST) from Jun 13"),
    ).toBeVisible();
    const flight = plans(page, "Saturday, June 12").getByRole("listitem");
    await expect(flight).toContainText("19:40 EDT → 07:35 WEST (+1)");
    await expect(flight).toContainText("EDT");
  } else {
    const cal = page.getByRole("region", { name: "Calendar" });
    await expect(cal.getByText("New York · EDT")).toBeVisible();
    await expect(cal.getByText("Lisbon · WEST")).toBeVisible();
  }
  await expectNoSideways(page);
  await shot(page, "itinerary-zones");
});

// S-Long: Grandma's 90th + the Scandinavian rail adventure, 21 days across three zones.
const LONG: Item[] = [
  {
    title: "SK 910 · EWR → OSL",
    category: "transport",
    start: "2027-08-01",
    end: "2027-08-02",
    from: "18:05",
    to: "07:55",
    zone: "America/New_York",
    endZone: "Europe/Oslo",
  },
  {
    title: "Hotel Continental, a very long hotel name that should not push anything sideways",
    category: "lodging",
    start: "2027-08-02",
    end: "2027-08-09",
    allDay: true,
  },
  {
    title: "Grandma’s 90th dinner",
    category: "food",
    start: "2027-08-07",
    from: "18:00",
    to: "22:00",
  },
  { title: "Fjord cruise", category: "tour", start: "2027-08-09", from: "09:00", to: "12:00" },
  {
    title: "FI 319 · CPH → KEF",
    category: "transport",
    start: "2027-08-18",
    from: "13:00",
    to: "14:25",
    zone: "Europe/Copenhagen",
    endZone: "Atlantic/Reykjavik",
  },
  {
    title: "Blue Lagoon",
    category: "sight",
    start: "2027-08-20",
    from: "10:00",
    to: "13:00",
    zone: "Atlantic/Reykjavik",
  },
];

test("a 3-week trip: every day reachable, nothing runs off the page", async ({ page }, info) => {
  const id = await makeTrip("Long", "2027-08-01", "2027-08-21", "Europe/Oslo");
  await addItems(id, LONG, "Europe/Oslo");
  await page.goto(`/trips/${id}?day=2027-08-09`);

  if (info.project.name === "phone") {
    const days = page.getByRole("group", { name: "Trip days" }).getByRole("button");
    await expect(days).toHaveCount(21);
    await expect(days.nth(20)).toHaveText("21");
    await expect(plans(page, "Monday, August 9")).toContainText("Fjord cruise");
    await expectNoSideways(page);
    await shot(page, "itinerary-long");

    // The last day, past the zone change, in Reykjavik time.
    await page.getByRole("button", { name: "Fri, Aug 20" }).click();
    await expect(plans(page, "Friday, August 20")).toContainText("Blue Lagoon");
    await expect(page.getByText("Day 20 of 21 · times in Reykjavik (GMT)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next day" })).toBeEnabled();
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page.getByRole("button", { name: "Next day" })).toBeDisabled();
    await expectNoSideways(page);
  } else {
    const cal = page.getByRole("region", { name: "Calendar" });
    await expect(cal.getByRole("heading", { name: "Aug 8 – 14" })).toBeVisible();
    await expect(cal.getByRole("list", { name: /^Plans for / })).toHaveCount(7);
    await expectNoSideways(page);
    await shot(page, "itinerary-long-week");

    await cal.getByRole("button", { name: "Whole trip" }).click();
    await expect(cal.getByRole("heading", { name: "Aug 1 – 21" })).toBeVisible();
    await expect(cal.getByRole("list", { name: /^Plans for / })).toHaveCount(21);
    await expect(plans(cal, "Friday, August 20")).toContainText("Blue Lagoon");
    // The board scrolls sideways inside itself; the page doesn't.
    await expectNoSideways(page);
    await shot(page, "itinerary-long-trip");
    await cal.getByRole("list", { name: "Plans for Saturday, August 21" }).scrollIntoViewIfNeeded();
    await shot(page, "itinerary-long-trip-end");
  }
  await expectNoViolations(page);
});
