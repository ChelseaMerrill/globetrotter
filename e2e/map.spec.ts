import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

// The map is the sketch map in tests (MAPS_PROVIDER=fake): same pins, no Google tiles.
const sql = neon(process.env.DATABASE_URL!);
let tripId = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Map ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      '2027-06-12', '2027-06-21', 2027, 'Europe/Lisbon')
    returning id`;
  tripId = trip.id;
  await sql`insert into traveler (trip_id, name, is_me) values (${tripId}, 'Me', true)`;
});

test.afterEach(async () => {
  await sql`delete from trip where id = ${tripId}`;
});

async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

async function place(gid: string, name: string, address: string, lat: number, lng: number) {
  const [p] = await sql`
    insert into place (google_place_id, name, address, lat, lng, types)
    values (${gid}, ${name}, ${address}, ${lat}, ${lng}, ${["point_of_interest"]})
    on conflict (google_place_id) do update set lat = excluded.lat, lng = excluded.lng
    returning id`;
  return p.id as string;
}

/** Two scheduled places in Lisbon, an idea in Porto, and an item with no place (not pinned). */
async function seed() {
  const belem = await place(
    "e2e-map-belem",
    "Belém Tower",
    "Av. Brasília, 1400-038 Lisboa, Portugal",
    38.6916,
    -9.216,
  );
  const tom = await place(
    "e2e-map-tom",
    "Time Out Market",
    "Av. 24 de Julho 49, 1200-479 Lisboa, Portugal",
    38.7069,
    -9.1459,
  );
  const lello = await place(
    "e2e-map-lello",
    "Livraria Lello",
    "R. das Carmelitas 144, 4050-161 Porto, Portugal",
    41.1469,
    -8.6149,
  );
  await sql`
    insert into itinerary_item (trip_id, place_id, title, category, start_date, end_date, start_time, end_time, time_zone)
    values (${tripId}, ${belem}, 'Belém Tower', 'sight', '2027-06-14', '2027-06-14', '10:00', '11:30', 'Europe/Lisbon'),
      (${tripId}, ${tom}, 'Time Out Market', 'food', '2027-06-14', '2027-06-14', '13:00', '14:00', 'Europe/Lisbon'),
      (${tripId}, null, 'Pack', 'other', '2027-06-13', '2027-06-13', '09:00', '10:00', 'Europe/Lisbon')`;
  const [idea] = await sql`
    insert into idea (trip_id, name, category, place_id) values (${tripId}, 'Livraria Lello', 'sight', ${lello})
    returning id`;
  return { ideaId: idea.id as string };
}

const pins = (page: Page) =>
  page.getByRole("button", { name: /^(Belém Tower|Time Out Market|Livraria Lello)/ });

test("pins, filters, preview and legend", async ({ page }, info) => {
  const { ideaId } = await seed();
  await page.goto(`/trips/${tripId}/map`);
  const show = page.getByRole("group", { name: "Show" });
  await expect(show.getByRole("button", { name: "All · 3" })).toBeVisible({ timeout: 15_000 });
  await expect(show.getByRole("button", { name: "Scheduled · 2" })).toBeVisible();
  const map = page.locator("main");
  await expect(map.getByRole("button", { name: "Livraria Lello, idea" })).toBeVisible();
  await expect(map.getByRole("button", { name: "Pack" })).toHaveCount(0);

  // The two Lisbon places are close together on a Lisbon–Porto map: one bubble, tap to zoom.
  const bubble = map.getByRole("button", { name: "Lisboa: 2 places" });
  if (await bubble.isVisible()) {
    await bubble.click();
    await expect(map.getByRole("button", { name: "Whole trip" })).toBeVisible();
  }
  // Preview with Navigate and details.
  await map.getByRole("button", { name: "Belém Tower", exact: true }).click();
  const preview = page.getByRole("region", { name: "Belém Tower preview" });
  await expect(preview.getByText("Mon, Jun 14 · 10:00")).toBeVisible();
  await expect(preview.getByRole("link", { name: "Navigate" })).toHaveAttribute(
    "href",
    /destination=Bel%C3%A9m\+Tower&destination_place_id=e2e-map-belem/,
  );
  await expect(preview.getByRole("link", { name: "Open details" })).toHaveAttribute(
    "href",
    `/trips/${tripId}?day=2027-06-14`,
  );
  await shot(page, "map");
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations).toEqual([]);
  await preview.getByRole("button", { name: "Close preview" }).click();
  await expect(preview).toBeHidden();

  // Ideas only.
  await show.getByRole("button", { name: "Ideas · 1" }).click();
  if (await map.getByRole("button", { name: "Whole trip" }).isVisible()) {
    await map.getByRole("button", { name: "Whole trip" }).click();
  }
  await expect(pins(page).filter({ visible: true })).toHaveCount(
    info.project.name.includes("laptop") ? 2 : 1, // plus its row in the Places list
  );
  await map.getByRole("button", { name: "Livraria Lello, idea" }).click();
  const idea = page.getByRole("region", { name: "Livraria Lello preview" });
  await expect(idea.getByText("Not scheduled · Porto")).toBeVisible();
  await expect(idea.getByRole("link", { name: "Open details" })).toHaveAttribute(
    "href",
    `/trips/${tripId}/ideas/${ideaId}`,
  );

  await page.getByRole("button", { name: "Legend" }).click();
  const legend = page.getByRole("region", { name: "Legend" });
  await expect(legend.getByText("Transport hub")).toBeVisible();
  await legend.getByRole("button", { name: "Close legend" }).click();
  await expect(legend).toBeHidden();
});

test("near me shows where you are", async ({ page, context }) => {
  await seed();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 38.71, longitude: -9.14 });
  await page.goto(`/trips/${tripId}/map`);
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.getByRole("img", { name: "You are here" })).toBeVisible();
});

test("location denied explains how to turn it on", async ({ page }) => {
  await seed();
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_ok, fail) =>
      fail?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError);
  });
  await page.goto(`/trips/${tripId}/map`);
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Location is off" })).toContainText(
    "Turn on location for Globetrotter",
  );
});

test("no places yet", async ({ page }) => {
  await page.goto(`/trips/${tripId}/map`);
  await expect(page.getByRole("heading", { name: "Nothing on the map yet" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("link", { name: "Add an idea" })).toHaveAttribute(
    "href",
    `/trips/${tripId}/ideas/new`,
  );
});

test("offline lists the places by town", async ({ page, context }) => {
  await seed();
  await page.goto(`/trips/${tripId}/map`);
  await expect(page.getByRole("button", { name: "All · 3" })).toBeVisible({ timeout: 15_000 });
  await context.setOffline(true);
  await expect(page.getByText("The map needs a connection. Here are your places.")).toBeVisible();
  const lisbon = page.getByRole("region", { name: "Lisboa" });
  await expect(lisbon.getByText("Lisboa · 2 places")).toBeVisible();
  await expect(lisbon.getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Porto" }).getByRole("link")).toContainText(
    "Livraria Lello",
  );
  await shot(page, "map-offline");
  await context.setOffline(false);
});

test("export to Google My Maps downloads a KML file", async ({ page, context }) => {
  await seed();
  await sql`update trip set title = 'Portugal with the Crew' where id = ${tripId}`;
  await page.goto(`/trips/${tripId}/map`);
  await page.getByRole("button", { name: "Export to Google My Maps" }).click();
  const sheet = page.getByRole("dialog", { name: "Export to Google My Maps" });
  await expect(sheet.getByRole("checkbox", { name: /Itinerary places/ })).toBeChecked();
  await expect(sheet.getByText("Portugal-with-the-Crew.kml")).toBeVisible();
  await shot(page, "map-export");
  const axe = await new AxeBuilder({ page }).include("dialog").analyze();
  expect(axe.violations).toEqual([]);

  // Both folders.
  let [download] = await Promise.all([
    page.waitForEvent("download"),
    sheet.getByRole("button", { name: "Download KML" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Portugal-with-the-Crew.kml");
  let kml = await readDownload(download);
  expect(kml).toContain("<Folder><name>Itinerary</name>");
  expect(kml).toContain("<Folder><name>Ideas</name>");
  expect(kml).toContain("<name>Belém Tower</name>");
  expect(kml).toContain("Mon, Jun 14 · 10:00");
  expect(kml).not.toContain("<name>Pack</name>");

  // Without ideas; and it works offline (built in the browser).
  await sheet.getByText("Unscheduled ideas").click();
  await expect(sheet.getByRole("checkbox", { name: /Unscheduled ideas/ })).not.toBeChecked();
  await context.setOffline(true);
  [download] = await Promise.all([
    page.waitForEvent("download"),
    sheet.getByRole("button", { name: "Download KML" }).click(),
  ]);
  kml = await readDownload(download);
  expect(kml).toContain("<Folder><name>Itinerary</name>");
  expect(kml).not.toContain("Livraria Lello");
  await context.setOffline(false);

  // Nothing ticked, nothing to download.
  await sheet.getByText("Itinerary places").click();
  await expect(sheet.getByRole("button", { name: "Download KML" })).toBeDisabled();
});

async function readDownload(download: import("@playwright/test").Download) {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks).toString("utf8");
}
