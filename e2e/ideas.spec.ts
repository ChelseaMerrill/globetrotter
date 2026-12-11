import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

// Places search uses canned results in tests (PLACES_PROVIDER=fake).
const sql = neon(process.env.DATABASE_URL!);
let tripId = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Ideas ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2027-06-12', '2027-06-21', 2027, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  await sql`insert into traveler (trip_id, name, is_me) values (${tripId}, 'Me', true)`;
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

async function openAddIdea(page: Page) {
  await page.goto(`/trips/${tripId}/ideas`);
  await expect(page.getByRole("heading", { name: "Pin some ideas" })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("link", { name: "Add an idea" }).click();
  // First visit compiles the page in dev; allow for a busy machine.
  await expect(page.getByRole("heading", { name: "Add idea" })).toBeVisible({ timeout: 15_000 });
}

// Flow 2: Ideas → search "Time Out Market" → save with a note → it's in the list.
test("search Google Places, pick a result, add a note and save", async ({ page }) => {
  await openAddIdea(page);
  await page.getByLabel("Search places").fill("Time Out Market");
  const places = page.getByRole("list", { name: "Places" });
  await expect(places.getByRole("button")).toHaveCount(2);
  await expect(places).toContainText("Time Out Market Porto");
  await expect(page.getByText("Results from Google Places")).toBeVisible();
  await shot(page, "idea-search");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await places.getByRole("button", { name: /Time Out Market Lisboa/ }).click();
  const details = page.getByRole("region", { name: "Place details" });
  await expect(details).toContainText("Time Out Market Lisboa");
  await expect(details).toContainText("★ 4.5 · Moderate");
  await expect(details.getByRole("link", { name: "timeoutmarket.com" })).toBeVisible();
  await expect(page.getByLabel("Category")).toHaveValue("food");
  await expect(page.getByText("suggested from Google")).toBeVisible();
  await page.getByLabel("Your notes").fill("go hungry — Sam’s tip");
  await shot(page, "idea-picked");
  const picked = await new AxeBuilder({ page }).analyze();
  expect(picked.violations).toEqual([]);

  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/ideas`, { timeout: 15_000 });
  await expect(page.getByText("Idea saved")).toBeVisible();
  const card = page.getByRole("list", { name: "Ideas" }).getByRole("listitem");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Time Out Market Lisboa");
  await expect(card).toContainText("Restaurant");
  await expect(card).toContainText("go hungry — Sam’s tip");
  await shot(page, "ideas-list");

  const [idea] = await sql`
    select i.name, i.category, i.notes, i.status, p.google_place_id, p.time_zone
    from idea i join place p on p.id = i.place_id where i.trip_id = ${tripId}`;
  expect(idea).toEqual({
    name: "Time Out Market Lisboa",
    category: "food",
    notes: "go hungry — Sam’s tip",
    status: "idea",
    google_place_id: "fake-time-out-lisboa",
    time_zone: "Europe/Lisbon",
  });
});

test("add an idea by name when Places has nothing", async ({ page }) => {
  await openAddIdea(page);
  await page.getByLabel("Search places").fill("Miradouro secreto");
  await expect(page.getByText("No places found for “Miradouro secreto”.")).toBeVisible();
  await page.getByRole("button", { name: "Add “Miradouro secreto” by name" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Miradouro secreto");
  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page.getByText("Pick a category.")).toBeVisible();
  await page.getByLabel("Category").selectOption("sight");
  await page.getByRole("button", { name: "Save idea" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/ideas`, { timeout: 15_000 });
  await expect(page.getByRole("list", { name: "Ideas" })).toContainText("Miradouro secreto");
  const [idea] = await sql`select category, place_id from idea where trip_id = ${tripId}`;
  expect(idea).toEqual({ category: "sight", place_id: null });
});

/** Seeds the brief's ideas board: places, ideas, and one scheduled into the itinerary. */
async function seedBoard() {
  const place = async (
    gid: string,
    name: string,
    address: string,
    rating: number,
    price: number | null,
  ) => {
    const [p] = await sql`
      insert into place (google_place_id, name, address, rating, price_level, types, hours, website, time_zone)
      values (${gid}, ${name}, ${address}, ${rating}, ${price}, ${["point_of_interest"]},
        ${JSON.stringify(["Monday: 9:30 AM – 7:00 PM", "Tuesday: 9:30 AM – 7:00 PM", "Wednesday: 9:30 AM – 7:00 PM", "Thursday: 9:30 AM – 7:00 PM", "Friday: 9:30 AM – 7:00 PM", "Saturday: 9:30 AM – 7:00 PM", "Sunday: Closed"])}::jsonb,
        'https://www.livrarialello.pt/', 'Europe/Lisbon')
      on conflict (google_place_id) do update set name = excluded.name
      returning id`;
    return p.id as string;
  };
  const ids: Record<string, string> = {};
  const rows: [string, string, string, string | null, string | null][] = [
    [
      "Time Out Market",
      "food",
      "planned",
      "go hungry — Sam’s tip",
      await place(
        "e2e-tom",
        "Time Out Market",
        "Av. 24 de Julho 49, 1200-479 Lisboa, Portugal",
        4.5,
        2,
      ),
    ],
    [
      "Belém Tower",
      "sight",
      "booked",
      null,
      await place("e2e-belem", "Belém Tower", "Av. Brasília, 1400-038 Lisboa, Portugal", 4.6, 1),
    ],
    ["Sintra day tour", "tour", "booked", "book 2 weeks ahead!", null],
    [
      "Livraria Lello",
      "sight",
      "idea",
      "recommended by Sam · tickets online",
      await place(
        "e2e-lello",
        "Livraria Lello",
        "R. das Carmelitas 144, 4050-161 Porto, Portugal",
        4.4,
        1,
      ),
    ],
    ["Port tasting at Graham’s", "activity", "idea", null, null],
    ["Cervejaria Ramiro", "food", "done", null, null],
  ];
  for (const [name, category, status, notes, placeId] of rows) {
    const [i] = await sql`
      insert into idea (trip_id, name, category, status, notes, place_id)
      values (${tripId}, ${name}, ${category}, ${status}, ${notes}, ${placeId}) returning id`;
    ids[name] = i.id;
  }
  await sql`
    insert into itinerary_item (trip_id, idea_id, title, category, start_date, end_date, time_zone)
    values (${tripId}, ${ids["Time Out Market"]}, 'Time Out Market', 'food', '2027-06-14', '2027-06-14', 'Europe/Lisbon')`;
  return ids;
}

const cards = (page: Page) => page.getByRole("list", { name: "Ideas" }).getByRole("listitem");

test("the ideas board: cards, filters by category and status", async ({ page }) => {
  await seedBoard();
  await page.goto(`/trips/${tripId}/ideas`);
  await expect(cards(page)).toHaveCount(6, { timeout: 15_000 });
  await expect(page.getByText("6 pins")).toBeVisible();
  const tom = cards(page).filter({ hasText: "Time Out Market" });
  await expect(tom).toContainText("Planned · Jun 14");
  await expect(tom).toContainText("★ 4.5 · Moderate · Lisboa");
  await expect(tom).toContainText("go hungry — Sam’s tip");
  await shot(page, "ideas-board");
  // In the app shell, like the other trip pages (its two <header>s are a known best-practice note).
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations).toEqual([]);

  const filters = page.getByRole("group", { name: "Filter ideas" });
  await filters.getByRole("button", { name: "Sight · 2" }).click();
  await expect(cards(page)).toHaveCount(2);
  await page.getByLabel("Filter by status").selectOption("booked");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Belém Tower");
  await page.getByLabel("Filter by status").selectOption("done");
  await expect(page.getByText("No ideas match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(cards(page)).toHaveCount(6);
});

test("idea detail: status, edit and delete", async ({ page }) => {
  const ids = await seedBoard();
  await page.goto(`/trips/${tripId}/ideas`);
  await page.getByRole("link", { name: "Livraria Lello", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Livraria Lello" })).toBeVisible({
    timeout: 15_000,
  });
  // The board stays mounted (hidden) behind this page, so look at what's visible.
  await expect(
    page.getByText("recommended by Sam · tickets online").filter({ visible: true }),
  ).toBeVisible();
  const details = page.getByRole("list", { name: "Details" });
  await expect(details).toContainText("4.4 on Google");
  await expect(details).toContainText("R. das Carmelitas 144");
  await expect(details.getByRole("link", { name: "livrarialello.pt" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Navigate" })).toHaveAttribute(
    "href",
    /google\.com\/maps\/dir\/\?api=1&destination=Livraria\+Lello&destination_place_id=e2e-lello/,
  );
  await shot(page, "idea-detail");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  // Status changes save straight away.
  await page.getByRole("radio", { name: "Booked" }).click();
  await expect(page.getByRole("radio", { name: "Booked" })).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(
      async () =>
        (await sql`select status from idea where id = ${ids["Livraria Lello"]}`)[0].status,
    )
    .toBe("booked");

  // Edit.
  await page.getByRole("button", { name: "Edit or delete" }).click();
  const sheet = page.getByRole("dialog", { name: "Edit idea" });
  await sheet.getByLabel("Name").fill("");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Give it a name, or pick a place.")).toBeVisible();
  await sheet.getByLabel("Name").fill("Livraria Lello & Irmão");
  await sheet.getByLabel("Your notes").fill("go before 11 — the line gets long");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("heading", { name: "Livraria Lello & Irmão" })).toBeVisible();
  await expect(
    page.getByText("go before 11 — the line gets long").filter({ visible: true }),
  ).toBeVisible();

  // Delete.
  await page.getByRole("button", { name: "Edit or delete" }).click();
  await page
    .getByRole("dialog", { name: "Edit idea" })
    .getByRole("button", { name: "Delete idea" })
    .click();
  const confirm = page.getByRole("dialog", { name: "Delete “Livraria Lello & Irmão”?" });
  await confirm.getByRole("button", { name: "Delete idea" }).click();
  await expect(page).toHaveURL(`/trips/${tripId}/ideas`, { timeout: 15_000 });
  await expect(page.getByText("Idea deleted")).toBeVisible();
  await expect(cards(page)).toHaveCount(5);
});
