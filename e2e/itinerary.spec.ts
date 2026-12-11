import { neon } from "@neondatabase/serverless";
import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

const sql = neon(process.env.DATABASE_URL!);
const tripIds: string[] = [];

async function makeTrip(name: string, start: string, end: string, zone = "Europe/Lisbon") {
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Itinerary ${name} ${Date.now().toString(36)}`},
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

async function addItems(tripId: string, items: Item[]) {
  for (const i of items) {
    await sql`
      insert into itinerary_item (trip_id, title, category, start_date, end_date, start_time,
        end_time, all_day, time_zone, end_time_zone)
      values (${tripId}, ${i.title}, ${i.category}, ${i.start}, ${i.end ?? i.start},
        ${i.from ?? null}, ${i.to ?? null}, ${i.allDay ?? false}, ${i.zone ?? "Europe/Lisbon"},
        ${i.endZone ?? null})`;
  }
}

// The Portugal trip from the designs: a JFK → LIS overnight flight, a stay, a few days out.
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
  {
    title: "Lisbon apartment",
    category: "lodging",
    start: "2027-06-13",
    end: "2027-06-17",
    allDay: true,
  },
  { title: "Belém Tower", category: "sight", start: "2027-06-14", from: "10:00", to: "11:30" },
  { title: "Time Out Market", category: "food", start: "2027-06-14", from: "13:00", to: "14:30" },
  { title: "Sintra day tour", category: "tour", start: "2027-06-15", from: "09:00", to: "17:00" },
  {
    title: "Train → Porto",
    category: "transport",
    start: "2027-06-17",
    from: "11:05",
    to: "14:00",
  },
];

let tripId = "";

test.beforeEach(async ({ context }) => {
  await signInAs(context);
  tripId = await makeTrip("Portugal", "2027-06-12", "2027-06-21");
  await addItems(tripId, PORTUGAL);
});

test.afterEach(async () => {
  while (tripIds.length) await sql`delete from trip where id = ${tripIds.pop()!}`;
});

const plans = (page: Page | Locator, day: string) =>
  page.getByRole("list", { name: `Plans for ${day}` });

test("phone: one day at a time, the flight on both of its days", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone layout");
  await page.goto(`/trips/${tripId}`);

  // Before the trip it opens on the first day, in New York time for the flight.
  await expect(page.getByRole("heading", { name: "Saturday, June 12" })).toBeVisible();
  await expect(
    page.getByText("New York time (EDT) today · Lisbon (WEST) from Jun 13"),
  ).toBeVisible();
  const sat = plans(page, "Saturday, June 12").getByRole("listitem");
  await expect(sat).toHaveCount(1);
  await expect(sat).toContainText("TAP TP 210 · JFK → LIS");
  await expect(sat).toContainText("19:40 EDT → 07:35 WEST (+1)");

  // Next day: the landing, and the stay begins.
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByRole("heading", { name: "Sunday, June 13" })).toBeVisible();
  await expect(page.getByText("Day 2 of 10 · times in Lisbon (WEST)")).toBeVisible();
  await expect(plans(page, "Sunday, June 13")).toContainText("TAP TP 210");
  await expect(page.getByRole("list", { name: "All day" })).toContainText(
    "Lisbon apartmentJun 13–17 · night 1 of 4",
  );

  // Pick a day from the strip; the address remembers it.
  await page.getByRole("button", { name: "Mon, Jun 14" }).click();
  await expect(page.getByRole("heading", { name: "Monday, June 14" })).toBeVisible();
  const mon = plans(page, "Monday, June 14").getByRole("listitem");
  await expect(mon).toHaveCount(2);
  await expect(mon.first()).toContainText("Belém Tower");
  await expect(mon.first()).toContainText("10:00 – 11:30");
  await expect(mon.last()).toContainText("Time Out Market");
  await expect(page).toHaveURL(/day=2027-06-14/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Monday, June 14" })).toBeVisible();

  // A day with nothing timed says so.
  await page.getByRole("button", { name: "Sun, Jun 20" }).click();
  await expect(page.getByText("Nothing at set times this day.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Previous day" })).toBeEnabled();
  await page.getByRole("button", { name: "Mon, Jun 21" }).click();
  await expect(page.getByRole("button", { name: "Next day" })).toBeDisabled();
});

test("phone: swiping changes the day", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone layout");
  await page.goto(`/trips/${tripId}?day=2027-06-14`);
  await expect(page.getByRole("heading", { name: "Monday, June 14" })).toBeVisible();
  const body = plans(page, "Monday, June 14");
  const box = (await body.boundingBox())!;
  const y = box.y + 40;
  await page.evaluate(
    ({ x1, x2, y }) => {
      const target = document.elementFromPoint(x1, y)!;
      const touch = (x: number) => new Touch({ identifier: 1, target, clientX: x, clientY: y });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          touches: [touch(x1)],
          changedTouches: [touch(x1)],
        }),
      );
      target.dispatchEvent(
        new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(x2)] }),
      );
    },
    { x1: box.x + box.width - 20, x2: box.x + 20, y },
  );
  await expect(page.getByRole("heading", { name: "Tuesday, June 15" })).toBeVisible();
});

test("laptop: week, day and whole trip", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "laptop layout");
  await page.goto(`/trips/${tripId}`);
  const cal = page.getByRole("region", { name: "Calendar" });

  await expect(cal.getByRole("heading", { name: "Jun 12 – 18" })).toBeVisible();
  // Zones are named where they change: New York for the flight out, then Lisbon.
  await expect(cal.getByText("New York · EDT")).toBeVisible();
  await expect(cal.getByText("Lisbon · WEST")).toBeVisible();
  await expect(cal.getByRole("list", { name: "All day" })).toContainText(
    "Lisbon apartmentJun 13–17 · 4 nights",
  );
  await expect(plans(cal, "Saturday, June 12")).toContainText("19:40 EDT →");
  await expect(plans(cal, "Sunday, June 13")).toContainText("→ 07:35 WEST");
  await expect(plans(cal, "Tuesday, June 15")).toContainText("Sintra day tour09:00–17:00");
  for (const d of ["Monday, June 14", "Thursday, June 17", "Friday, June 18"]) {
    await expect(plans(cal, d)).toBeAttached();
  }

  await cal.getByRole("button", { name: "Next week" }).click();
  await expect(cal.getByRole("heading", { name: "Jun 19 – 21" })).toBeVisible();
  await expect(cal.getByRole("button", { name: "Next week" })).toBeDisabled();
  await expect(cal.getByRole("list", { name: "All day" })).toHaveCount(0);

  await cal.getByRole("button", { name: "Whole trip" }).click();
  await expect(cal.getByRole("heading", { name: "Jun 12 – 21" })).toBeVisible();
  await expect(cal.getByRole("list", { name: /^Plans for / })).toHaveCount(10);

  await cal.getByRole("button", { name: "Day", exact: true }).click();
  await expect(cal.getByRole("heading", { name: "Saturday, June 19" })).toBeVisible();
  await cal.getByRole("button", { name: "Previous day" }).click();
  await expect(cal.getByRole("heading", { name: "Friday, June 18" })).toBeVisible();
});

test("opens on today during a trip", async ({ page }, info) => {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const now = new Date();
  const id = await makeTrip(
    "Now",
    iso(new Date(now.getTime() - 2 * 86_400_000)),
    iso(new Date(now.getTime() + 2 * 86_400_000)),
    "UTC",
  );
  await addItems(id, [
    { title: "Lunch", category: "food", start: iso(now), from: "12:00", to: "13:00" },
  ]);
  await page.goto(`/trips/${id}`);
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(now);
  if (info.project.name === "laptop") {
    // The week holding today is shown; Day narrows it to today.
    await page.getByRole("button", { name: "Day", exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: today }).filter({ visible: true })).toBeVisible();
});

test("a trip with no plans, or no dates, says what to do", async ({ page }) => {
  const empty = await makeTrip("Empty", "2027-06-12", "2027-06-21");
  await page.goto(`/trips/${empty}`);
  await expect(page.getByRole("heading", { name: "No plans yet" })).toBeVisible();
  await page.getByRole("button", { name: "Add an item" }).click();
  await expect(page.getByRole("dialog", { name: "Add to Sat, Jun 12" })).toBeVisible();

  const [undated] = await sql`
    insert into trip (title, year, time_zone) values (${`E2E Itinerary Undated ${Date.now()}`}, 2027, 'UTC')
    returning id`;
  tripIds.push(undated.id);
  await page.goto(`/trips/${undated.id}`);
  await expect(page.getByRole("heading", { name: "No dates yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add dates" })).toHaveAttribute(
    "href",
    `/trips/${undated.id}/edit`,
  );
});

test("phone: add an item with the button, then edit it", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone layout");
  await page.goto(`/trips/${tripId}?day=2027-06-14`);
  await page.getByRole("button", { name: "Add itinerary item" }).click();
  const sheet = page.getByRole("dialog", { name: "Add to Mon, Jun 14" });

  // Nothing typed: the sheet says what's missing and stays open.
  await sheet.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(sheet.getByText("Give it a name")).toBeVisible();
  await expect(sheet.getByText("Pick a start time, or choose All day.")).toBeVisible();

  await sheet.getByLabel("Starts", { exact: true }).fill("08:00");
  await sheet.getByLabel("Ends", { exact: true }).fill("09:00");
  await sheet.getByLabel("Place or title").fill("Pastéis de Belém");
  await sheet.getByText("Restaurant").click();
  await sheet.getByLabel("Notes").fill("Get there before the line");
  await sheet.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(sheet).toBeHidden();

  const mon = plans(page, "Monday, June 14").getByRole("listitem");
  await expect(mon).toHaveCount(3);
  await expect(mon.first()).toContainText("Pastéis de Belém08:00 – 09:00");

  await mon.first().getByRole("button").click();
  await page
    .getByRole("dialog", { name: "Pastéis de Belém" })
    .getByRole("button", { name: "Edit", exact: true })
    .first()
    .click();
  const edit = page.getByRole("dialog", { name: "Edit Pastéis de Belém" });
  await expect(edit.getByLabel("Notes")).toHaveValue("Get there before the line");
  await expect(edit.getByRole("radio", { name: "Restaurant" })).toBeChecked();
  await edit.getByLabel("Ends", { exact: true }).fill("09:30");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Item saved" })).toBeVisible();
  // Saving returns to the item's detail.
  const detail = page.getByRole("dialog", { name: "Pastéis de Belém" });
  await expect(detail.getByText("Mon, Jun 14 · 08:00 – 09:30 · Lisbon time")).toBeVisible();
  await detail.getByRole("button", { name: "Close" }).click();
  await expect(mon.first()).toContainText("08:00 – 09:30");
});

test("schedule an idea; it becomes planned", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "once per run");
  const [idea] = await sql`
    insert into idea (trip_id, name, category) values (${tripId}, 'Cervejaria Ramiro', 'food')
    returning id`;
  await page.goto(`/trips/${tripId}?day=2027-06-16`);
  await page.getByRole("button", { name: "Add itinerary item" }).click();
  const sheet = page.getByRole("dialog", { name: "Add to Wed, Jun 16" });
  await sheet
    .getByRole("list", { name: "Ideas to schedule" })
    .getByRole("button", { name: /Cervejaria Ramiro/ })
    .click();
  await expect(sheet.getByLabel("Place or title")).toHaveValue("Cervejaria Ramiro");
  await expect(sheet.getByRole("radio", { name: "Restaurant" })).toBeChecked();
  await sheet.getByLabel("Starts", { exact: true }).fill("20:30");
  await sheet.getByLabel("Ends", { exact: true }).fill("22:00");
  await sheet.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(sheet).toBeHidden();

  const wed = plans(page, "Wednesday, June 16").getByRole("listitem");
  await expect(wed).toContainText("Cervejaria Ramiro");
  await expect(wed).toContainText("Planned");
  const [row] = await sql`select status from idea where id = ${idea.id}`;
  expect(row.status).toBe("planned");
});

test("laptop: tap an empty slot; add a flight and a stay", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "laptop layout");
  await page.goto(`/trips/${tripId}`);
  const cal = page.getByRole("region", { name: "Calendar" });

  // The grid starts at 00:00 this week (the flight lands at 07:35), 40px an hour.
  await plans(cal, "Wednesday, June 16")
    .locator("..")
    .click({ position: { x: 30, y: 15 * 40 + 10 } });
  let sheet = page.getByRole("dialog", { name: "Add to Wed, Jun 16" });
  await expect(sheet.getByLabel("Starts", { exact: true })).toHaveValue("15:00");
  await expect(sheet.getByLabel("Ends", { exact: true })).toHaveValue("16:00");
  await sheet.getByLabel("Place or title").fill("Fado in Alfama");
  await sheet.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(sheet).toBeHidden();
  await expect(plans(cal, "Wednesday, June 16")).toContainText("Fado in Alfama15:00–16:00");

  // A flight home: leaves Lisbon, lands in New York the next day... same day here.
  await cal.getByRole("button", { name: "Next week" }).click();
  await cal.getByRole("button", { name: "Add item" }).click();
  sheet = page.getByRole("dialog", { name: "Add to Sat, Jun 19" });
  await sheet.getByLabel("Place or title").fill("TP 209 · LIS → JFK");
  await sheet.getByText("Transport hub").click();
  await sheet.getByLabel("Date").fill("2027-06-21");
  await sheet.getByLabel("Starts", { exact: true }).fill("10:35");
  await sheet.getByLabel("Ends", { exact: true }).fill("13:20");
  await sheet.getByText(/^Times in /).click();
  await sheet.getByLabel("Ends in").selectOption("America/New_York");
  await sheet.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(sheet).toBeHidden();
  await expect(plans(cal, "Monday, June 21")).toContainText("10:35 WEST →");

  // A stay as an all-day banner.
  await cal.getByRole("button", { name: "Add item" }).click();
  sheet = page.getByRole("dialog", { name: "Add to Sat, Jun 19" });
  await sheet.getByLabel("Place or title").fill("Porto flat");
  await sheet.getByText("Lodging").click();
  await sheet.getByRole("button", { name: "All day" }).click();
  await expect(sheet.getByLabel("Starts", { exact: true })).toHaveCount(0);
  await sheet.getByLabel("Until").fill("2027-06-21");
  await sheet.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(sheet).toBeHidden();
  await expect(cal.getByRole("list", { name: "All day" })).toContainText(
    "Porto flatJun 19–21 · 2 nights",
  );
});

// Flow 4: Itinerary item → confirmation number and booking link → attach a PDF → see its cost.
test("book something: confirmation, link, attachment, cost, delete", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const [sintra] =
    await sql`select id from itinerary_item where trip_id = ${tripId} and title = 'Sintra day tour'`;
  const [idea] = await sql`
    insert into idea (trip_id, name, category, status) values (${tripId}, 'Sintra day tour', 'tour', 'booked')
    returning id`;
  await sql`update itinerary_item set idea_id = ${idea.id} where id = ${sintra.id}`;
  const people = [];
  for (const name of ["Alex", "Priya"]) {
    const [t] =
      await sql`insert into traveler (trip_id, name) values (${tripId}, ${name}) returning id`;
    people.push(t.id);
  }
  const [me] = await sql`select id from traveler where trip_id = ${tripId} and is_me`;
  const [cost] = await sql`
    insert into cost (trip_id, item_id, date, description, category, amount_home, home_currency,
      amount_orig, currency_orig, fx_rate, paid_by, split_method)
    values (${tripId}, ${sintra.id}, '2027-06-15', 'Sintra tour', 'tours', 28210, 'USD', 26000, 'EUR',
      1.085, ${people[0]}, 'equal') returning id`;
  await sql`
    insert into cost_share (cost_id, traveler_id, amount_home, amount_orig)
    values (${cost.id}, ${me.id}, 9404, 8667), (${cost.id}, ${people[0]}, 9403, 8667),
      (${cost.id}, ${people[1]}, 9403, 8666)`;

  await page.goto(`/trips/${tripId}?day=2027-06-15`);
  await page
    .getByRole("button", { name: /^Sintra day tour/ })
    .filter({ visible: true })
    .click();
  const detail = page.getByRole("dialog", { name: "Sintra day tour", exact: true });
  await expect(detail.getByText("Tue, Jun 15 · 09:00 – 17:00 · Lisbon time")).toBeVisible();
  await expect(detail.getByText("Booked")).toBeVisible();
  await expect(
    detail.getByRole("link", { name: /\$282\.10 · paid by Alex · split 3 ways/ }),
  ).toBeVisible();
  // The item links back to its idea's own page.
  await expect(detail.getByRole("link", { name: "Sintra day tour", exact: true })).toHaveAttribute(
    "href",
    new RegExp(`^/trips/${tripId}/ideas/[0-9a-f-]{36}$`),
  );
  await expect(
    detail.getByRole("link", { name: "Navigate to Sintra day tour in Google Maps" }),
  ).toHaveAttribute(
    "href",
    "https://www.google.com/maps/dir/?api=1&destination=Sintra%20day%20tour",
  );

  // Confirmation number and a booking link, through Edit.
  await detail.getByRole("button", { name: "Edit", exact: true }).first().click();
  const edit = page.getByRole("dialog", { name: "Edit Sintra day tour" });
  await edit.getByLabel("Confirmation number").fill("GYG-88213-PT");
  await edit.getByRole("button", { name: "Add a link" }).click();
  await edit.getByLabel("Link 1 name").fill("Manage booking");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit.getByText("Add the web address for “Manage booking”.")).toBeVisible();
  await edit.getByLabel("Link 1 address").fill("getyourguide.com/b/88213");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(detail.getByText("GYG-88213-PT")).toBeVisible();
  await expect(detail.getByRole("link", { name: "Manage booking" })).toHaveAttribute(
    "href",
    "https://getyourguide.com/b/88213",
  );
  await detail.getByRole("button", { name: "Copy confirmation number" }).click();
  await expect(detail.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("GYG-88213-PT");

  // Attach a PDF ticket: listed, viewable and downloadable by the owner.
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  await detail.getByLabel("Attachment file").setInputFiles({
    name: "Sintra tickets.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  const files = detail.getByRole("list", { name: "Attachments" }).getByRole("listitem");
  await expect(files).toHaveCount(1, { timeout: 15_000 });
  await expect(files).toContainText("Sintra-tickets.pdfPDF · 1 KB");
  const view = await files
    .getByRole("link", { name: /^Sintra-tickets\.pdf PDF/ })
    .getAttribute("href");
  let res = await page.request.get(view!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-disposition"]).toBe('inline; filename="Sintra-tickets.pdf"');
  const down = await files
    .getByRole("link", { name: "Download Sintra-tickets.pdf" })
    .getAttribute("href");
  res = await page.request.get(down!);
  expect(res.headers()["content-disposition"]).toBe('attachment; filename="Sintra-tickets.pdf"');
  // Not for anyone else.
  const stranger = await page.context().browser()!.newContext();
  // Signed out: redirected to sign in, never the file.
  const theirs = await stranger.request.get(new URL(view!, page.url()).href, { maxRedirects: 0 });
  expect(theirs.status()).not.toBe(200);
  expect(theirs.headers()["content-type"] ?? "").not.toContain("pdf");
  await stranger.close();

  await files.getByRole("button", { name: "Remove Sintra-tickets.pdf" }).click();
  await page
    .getByRole("dialog", { name: "Remove “Sintra-tickets.pdf”?" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(files).toHaveCount(0);

  // Delete the item: it leaves the calendar; the cost stays, unlinked; the booked idea stays booked.
  await detail.getByRole("button", { name: "Delete item" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete “Sintra day tour”?" });
  await expect(confirm).toContainText("1 link go too");
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(detail).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Item deleted" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Sintra day tour/ }).filter({ visible: true }),
  ).toHaveCount(0);
  const [after] = await sql`select item_id from cost where id = ${cost.id}`;
  expect(after.item_id).toBeNull();
  const [ideaAfter] = await sql`select status from idea where id = ${idea.id}`;
  expect(ideaAfter.status).toBe("booked");
  const left =
    await sql`select count(*)::int as n from attachment a join itinerary_item i on i.id = a.item_id where i.trip_id = ${tripId}`;
  expect(left[0].n).toBe(0);
});

test("a 3-week trip gets the compact day grid", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone layout");
  const long = await makeTrip("Long", "2027-08-01", "2027-08-21");
  await addItems(long, [
    { title: "Fjord cruise", category: "tour", start: "2027-08-09", from: "09:00", to: "12:00" },
  ]);
  await page.goto(`/trips/${long}`);
  const days = page.getByRole("group", { name: "Trip days" }).getByRole("button");
  await expect(days).toHaveCount(21);
  await expect(days.nth(20)).toHaveText("21");
  await page.getByRole("button", { name: "Mon, Aug 9" }).click();
  await expect(plans(page, "Monday, August 9")).toContainText("Fjord cruise");
});

test("itinerary has no WCAG A/AA violations", async ({ page }) => {
  await page.goto(`/trips/${tripId}?day=2027-06-14`);
  await expect(page.getByText("Belém Tower").filter({ visible: true }).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
