import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

test.beforeEach(async ({ context }) => signInAs(context));

/** Unique per run and project, so phone and laptop never touch each other's trips. */
const uniqueTitle = (label: string, project: string) =>
  `E2E ${label} ${project} ${Date.now().toString(36)}`;

/** From the trip page: Trip settings, then Delete trip. */
async function deleteTrip(page: Page, title: string, year: number) {
  await page.getByRole("link", { name: "Trip settings" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trip settings" })).toBeVisible();
  await page.getByRole("button", { name: "Delete trip" }).click();
  const dialog = page.getByRole("dialog", { name: `Delete “${title}”?` });
  const confirm = dialog.getByRole("button", { name: "Delete trip" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Trip name").fill(title.slice(0, -1));
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Trip name").fill(title);
  await confirm.click();
  await expect(page).toHaveURL(`/year/${year}`);
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
}

test("create a dated trip, land on it, find it under its year, delete it", async ({
  page,
}, info) => {
  const title = uniqueTitle("Portugal", info.project.name);
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill(title);

  const place = page.getByLabel("Add a city or country");
  await place.fill("Lisbon, Portugal");
  await place.press("Enter");
  await place.fill("Porto, Portugal");
  await page
    .getByRole("group", { name: "Destinations" })
    .getByRole("button", { name: "Add" })
    .click();
  await expect(page.getByRole("button", { name: "Remove Porto, Portugal" })).toBeVisible();

  await page.getByLabel("Start").fill("2027-06-12");
  await page.getByLabel("End").fill("2027-06-21");
  await expect(page.getByText("10 days · will be filed under 2027")).toBeVisible();

  const who = page.getByLabel("Add a traveler");
  for (const name of ["Alex", "Priya", "Jordan", "alex"]) {
    await who.fill(name);
    await who.press("Enter");
  }
  await page.getByRole("button", { name: "Remove Jordan" }).click();

  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  if (info.project.name === "phone") {
    await expect(page.getByText("Jun 12 – 21, 2027 · Lisbon & Porto")).toBeVisible();
    await page.getByRole("link", { name: "Back to 2027" }).click();
  } else {
    await expect(page.getByText("Sat, Jun 12 – Mon, Jun 21, 2027 · 10 days")).toBeVisible();
    await expect(page.getByText("Lisbon, Portugal · Porto, Portugal")).toBeVisible();
    await expect(page.getByText("Me, Alex, Priya", { exact: true })).toBeVisible();
    await page
      .getByRole("navigation", { name: "Years" })
      .getByRole("link", { name: "2027" })
      .click();
  }
  await expect(page).toHaveURL("/year/2027");
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

  await deleteTrip(page, title, 2027);
});

test("destinations come from Places search with their zones and photo, or as typed", async ({
  page,
}, info) => {
  const title = uniqueTitle("Japan", info.project.name);
  const year = new Date().getFullYear() + 2;
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill(title);
  await page.getByRole("button", { name: "No dates yet" }).click();
  await page.getByLabel("File it under").selectOption(String(year));

  const place = page.getByRole("combobox", { name: "Add a city or country" });
  const suggestions = page.getByRole("listbox", { name: "Destinations from Google Places" });
  await place.fill("tok");
  await suggestions.getByRole("option", { name: /Tokyo/ }).click();
  await expect(page.getByRole("button", { name: "Remove Tokyo, Japan" })).toBeVisible();
  await expect(place).toHaveValue("");
  // The trip's time zone follows the first picked destination.
  await expect(page.getByLabel("Time zone")).toHaveValue("Asia/Tokyo");
  await expect(page.getByText("From Tokyo, Japan.", { exact: false })).toBeVisible();

  await place.fill("Kyoto countryside");
  await expect(page.getByText("No matching places. Press Add to keep it as typed.")).toBeVisible();
  await place.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Kyoto countryside" })).toBeVisible();

  // A second city keeps its own zone; the trip still starts in the first one's.
  await place.fill("lisbon");
  await expect(suggestions.getByRole("option", { name: /Lisbon/ })).toBeVisible();
  await place.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Lisbon, Portugal" })).toBeVisible();
  const zone = page.getByLabel("Time zone");
  await expect(zone).toHaveValue("Asia/Tokyo");
  await expect(zone.locator('optgroup[label="This trip’s destinations"]')).toContainText(
    "Lisbon · Europe/Lisbon",
  );
  await expect(page.getByText(/follows your flights and places into the others/)).toBeVisible();
  // Without the first city, the next picked one sets the zone.
  await page.getByRole("button", { name: "Remove Tokyo, Japan" }).click();
  await expect(zone).toHaveValue("Europe/Lisbon");

  // No upload: the cover is a photo of the first picked destination.
  await expect(page.getByText("From Google Places")).toBeVisible();
  await expect(page.getByText("A photo of Lisbon, your first destination")).toBeVisible();

  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
  const cover = page.locator('img[src="/place-photo?place=fake-lisbon"]').first();
  await expect(cover).toBeVisible();
  expect(await cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Trip settings" }).filter({ visible: true }).click();
  await expect(
    page.getByText("Kyoto countryside · Lisbon, Portugal").filter({ visible: true }).first(),
  ).toBeVisible();
  await page.goBack();

  await deleteTrip(page, title, year);
});

test("an undated trip is filed under the picked year", async ({ page }, info) => {
  const title = uniqueTitle("Someday", info.project.name);
  const year = new Date().getFullYear() + 2;
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill(title);
  await page.getByRole("button", { name: "No dates yet" }).click();
  await page.getByLabel("File it under").selectOption(String(year));
  await page.getByRole("button", { name: "Create trip" }).click();

  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // In the header, and the itinerary asks for dates too.
  await expect(
    page
      .getByText(/^No dates yet/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Add dates" })).toBeVisible();
  // The year exists now: a tab on laptop; on the phone the trip header links back to it.
  await expect(
    info.project.name === "phone"
      ? page.getByRole("link", { name: `Back to ${year}` })
      : page.getByRole("navigation", { name: "Years" }).getByRole("link", { name: String(year) }),
  ).toBeVisible();
  await deleteTrip(page, title, year);
});

test("a cover photo is stored privately and shown on the trip", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "phone", "uploads once per run");
  const title = uniqueTitle("Cover", info.project.name);
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill(title);
  await page.getByLabel("Start").fill("2027-03-01");

  // A real 1200×800 image, drawn by the browser.
  const png = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 800;
    const g = c.getContext("2d")!;
    g.fillStyle = "#4C7A8C";
    g.fillRect(0, 0, 1200, 800);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(png) });
  await expect(page.getByRole("button", { name: "Remove cover photo" })).toBeVisible();
  await page.getByRole("button", { name: "Create trip" }).click();

  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // The private file streams through /files; wait for it to load rather than for layout.
  const cover = page.locator("header img"); // the trip header
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth), {
      timeout: 20_000,
    })
    .toBe(1200);
  const src = (await cover.getAttribute("src"))!;
  expect(src).toMatch(/^\/files\/trips\//);

  const owner = await page.request.get(src);
  expect(owner.status()).toBe(200);
  expect(owner.headers()["content-type"]).toBe("image/jpeg");
  expect(owner.headers()["cache-control"]).toContain("private");

  // Without a session the file isn't served.
  const stranger = await browser.newContext();
  const res = await stranger.request.get(src, { maxRedirects: 0 });
  expect(res.status()).not.toBe(200);
  await stranger.close();

  // Removing the cover in Edit trip clears it and deletes the stored file.
  await page.getByRole("link", { name: "Trip settings" }).filter({ visible: true }).click();
  await page.getByRole("link", { name: /^Cover photo/ }).click();
  await page.getByRole("button", { name: "Remove cover photo" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("list", { name: "Trip details" })).toContainText("Add a photo");
  // Blob storage can keep serving a just-read file for a short while after it's deleted.
  await expect
    .poll(async () => (await page.request.get(src)).status(), { timeout: 90_000 })
    .toBe(404);
  await page.getByRole("link", { name: "Back to trip" }).click();
  await expect(page.locator("header img")).toHaveCount(0);

  await deleteTrip(page, title, 2027);
});

test("the form explains what's missing", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByText("Give the trip a name.")).toBeVisible();
  await expect(page.getByText("Pick a start date, or choose “No dates yet”.")).toBeVisible();
  await expect(page.getByLabel("Trip name")).toHaveAttribute("aria-invalid", "true");
});

test("new trip form has no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/trips/new");
  const who = page.getByLabel("Add a traveler");
  await who.fill("Alex");
  await who.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Alex" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
