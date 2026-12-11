import { neon } from "@neondatabase/serverless";
import { del, put } from "@vercel/blob";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./auth";

/**
 * F30: read-only offline viewing. These run against a production build
 * (`next start`, see playwright.config.ts) because the service worker only
 * registers there.
 */

const sql = neon(process.env.DATABASE_URL!);
let tripId = "";
let ticketUrl = "";
const blobs: string[] = [];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (offset: number) => iso(new Date(Date.now() + offset * 86_400_000));

// A trip in progress (yesterday to four days out), with an item today, a
// ticket attached to it, and a shared cost.
test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${`E2E Offline ${info.project.name} ${Date.now().toString(36)}`},
      ${JSON.stringify([{ name: "Lisbon, Portugal" }])}::jsonb,
      ${day(-1)}, ${day(4)}, ${Number(day(-1).slice(0, 4))}, 'UTC')
    returning id`;
  tripId = trip.id;
  const people: string[] = [];
  for (const [i, name] of ["Me", "Alex"].entries()) {
    const [t] = await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i}) returning id`;
    people.push(t.id);
  }
  const [item] = await sql`
    insert into itinerary_item (trip_id, title, category, start_date, end_date, start_time,
      end_time, time_zone, confirmation_no)
    values (${tripId}, 'Tile museum', 'sight', ${day(0)}, ${day(0)}, '09:00', '11:00', 'UTC',
      'MNAZ-2231') returning id`;

  const pdf = Buffer.from(
    "%PDF-1.4\n% E2E offline ticket\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  );
  const blob = await put(`trips/${tripId}/items/${item.id}/Museum-ticket.pdf`, pdf, {
    access: "private",
    contentType: "application/pdf",
    addRandomSuffix: true,
  });
  blobs.push(blob.pathname);
  await sql`
    insert into attachment (item_id, blob_pathname, file_name, mime_type, size)
    values (${item.id}, ${blob.pathname}, 'Museum-ticket.pdf', 'application/pdf', ${pdf.length})`;
  ticketUrl = `/files/${blob.pathname.split("/").map(encodeURIComponent).join("/")}?name=Museum-ticket.pdf`;

  const [cost] = await sql`
    insert into cost (trip_id, date, description, category, amount_home, home_currency,
      amount_orig, currency_orig, fx_rate, paid_by, split_method)
    values (${tripId}, ${day(-1)}, 'Pastéis de nata', 'food', 1200, 'USD', 1200, 'USD', '1',
      ${people[1]}, 'equal') returning id`;
  await sql`
    insert into cost_share (cost_id, traveler_id, amount_orig, amount_home)
    values (${cost.id}, ${people[0]}, 600, 600), (${cost.id}, ${people[1]}, 600, 600)`;
});

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
  await sql`delete from trip where id = ${tripId}`;
  if (blobs.length) await del(blobs.splice(0)).catch(() => {});
});

const tripPages = () => [
  `/trips/${tripId}`,
  `/trips/${tripId}/ideas`,
  `/trips/${tripId}/costs`,
  `/trips/${tripId}/costs/balances`,
  ticketUrl,
];

/** Waits until the service worker has saved this trip's pages and its ticket. */
async function waitForOfflineCopy(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async (urls) => {
          if (!navigator.serviceWorker?.controller) return false;
          for (const url of urls) if (!(await caches.match(url))) return false;
          return true;
        }, tripPages()),
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(true);
}

/** Screenshots for design review: set SHOT to a folder. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}/${test.info().project.name}-${name}.png` });
  }
}

const banner = (page: Page) => page.getByRole("status").filter({ hasText: "You’re offline" });

test("an upcoming trip's itinerary, ideas, costs and attachments open offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForOfflineCopy(page);
  await expect(banner(page)).toHaveCount(0);

  await context.setOffline(true);

  // Itinerary, loaded from the saved copy.
  await page.goto(`/trips/${tripId}`);
  await expect(banner(page)).toBeVisible();
  // How fresh the saved copy is, remembered across the reload (S-Itinerary).
  await expect(
    page.getByText(/^Offline (copy )?· saved (just now|\d+ min ago)$/).filter({ visible: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Tile museum/ })
    .filter({ visible: true })
    .click();
  const detail = page.getByRole("dialog", { name: "Tile museum", exact: true });
  await expect(detail.getByText("MNAZ-2231")).toBeVisible();
  // Read-only: editing and navigating need a connection; the ticket still opens.
  await expect(detail.getByRole("button", { name: "Edit · needs a connection" })).toBeDisabled();
  await expect(detail.getByRole("button", { name: "Edit · offline" })).toBeDisabled();
  await expect(detail.getByText("needs a connection. Your tickets")).toBeVisible();
  await expect(detail.getByRole("button", { name: "Add attachment" })).toBeDisabled();
  const ticket = detail.getByRole("link", { name: /^Museum-ticket\.pdf/ });
  await expect(ticket).toHaveAttribute("href", ticketUrl);
  const saved = await page.evaluate(async (url) => {
    const res = await fetch(url);
    return { status: res.status, type: res.headers.get("content-type"), body: await res.text() };
  }, ticketUrl);
  expect(saved).toEqual({
    status: 200,
    type: "application/pdf",
    body: expect.stringContaining("E2E offline ticket"),
  });
  await shot(page, "offline-item");
  await detail.getByRole("button", { name: "Close" }).first().click();
  await expect(
    page
      .getByRole("button", { name: "Add itinerary item · needs a connection" })
      .or(page.getByRole("button", { name: "Add item" }))
      .filter({ visible: true }),
  ).toBeDisabled();

  // Costs, through the tabs (the app falls back to a full load, which the worker answers).
  await page
    .getByRole("navigation", { name: "Trip sections" })
    .getByRole("link", { name: "Costs" })
    .click();
  await expect(page).toHaveURL(`/trips/${tripId}/costs`);
  await expect(page.getByText("Pastéis de nata").filter({ visible: true }).first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add cost · needs a connection" }).filter({ visible: true }),
  ).toHaveAttribute("aria-disabled", "true");
  // Scanning needs a connection too (phone: camera button; laptop: Scan receipt).
  await expect(
    page
      .getByRole("link", { name: /^Scan receipt · needs a connection$/ })
      .filter({ visible: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await expect(banner(page)).toBeVisible();
  await shot(page, "offline-costs");

  // Balances and ideas.
  await page.goto(`/trips/${tripId}/costs/balances`);
  await expect(
    page
      .getByText(/Me\s*owes\s*Alex/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(
    page
      .getByRole("button", { name: /^Record a payment from Me to Alex/ })
      .filter({ visible: true }),
  ).toBeDisabled();
  await page
    .getByRole("navigation", { name: "Trip sections" })
    .getByRole("link", { name: "Ideas" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Ideas" }).filter({ visible: true }),
  ).toBeVisible();

  // A page that isn't saved explains itself instead of failing.
  await page.goto(`/trips/${tripId}/settings`).catch(() => {});
  await expect(page.getByRole("heading", { name: "Not saved for offline" })).toBeVisible();
  await shot(page, "offline-not-saved");
});

test("reconnecting refreshes the data", async ({ page, context }) => {
  await page.goto(`/trips/${tripId}/costs`);
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.reload();
  await expect(banner(page)).toBeVisible();
  await expect(page.getByText("Pastéis de nata").filter({ visible: true }).first()).toBeVisible();

  // Something changes elsewhere while this phone is offline.
  const [alex] = await sql`select id from traveler where trip_id = ${tripId} and name = 'Alex'`;
  const [tram] = await sql`
    insert into cost (trip_id, date, description, category, amount_home, home_currency,
      amount_orig, currency_orig, fx_rate, paid_by, split_method)
    values (${tripId}, ${day(0)}, 'Tram 28 tickets', 'transportation', 600, 'USD', 600, 'USD', '1',
      ${alex.id}, 'equal') returning id`;
  await sql`
    insert into cost_share (cost_id, traveler_id, amount_orig, amount_home)
    values (${tram.id}, ${alex.id}, 600, 600)`;
  await expect(page.getByText("Tram 28 tickets")).toHaveCount(0);

  await context.setOffline(false);
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByText("Tram 28 tickets").filter({ visible: true }).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole("link", { name: "Add cost", exact: true }).filter({ visible: true }),
  ).toHaveAttribute("href", `/trips/${tripId}/costs/new`);
});

test("installable, and the saved copy is the owner's alone", async ({ page, context, browser }) => {
  // Manifest and icons are public; the offline list is not.
  const stranger = await browser.newContext();
  const manifest = await stranger.request
    .get("/manifest.webmanifest", {
      maxRedirects: 0,
      headers: {},
    })
    .catch(() => null);
  expect(manifest?.status()).toBe(200);
  const json = await manifest!.json();
  expect(json).toMatchObject({ name: "Globetrotter", display: "standalone", start_url: "/" });
  for (const icon of json.icons as { src: string }[]) {
    expect((await stranger.request.get(icon.src, { maxRedirects: 0 })).status()).toBe(200);
  }
  const list = await stranger.request.get("/api/offline", { maxRedirects: 0 });
  expect(list.status()).not.toBe(200);
  await stranger.close();

  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await waitForOfflineCopy(page);

  // Signing out (or a session ending) lands on sign-in, which forgets the saved trips.
  await context.clearCookies();
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain("gt-pages-v1");
  // The two caches are deleted one after the other, so wait for both.
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain("gt-files-v1");

  await context.setOffline(true);
  await page.goto(`/trips/${tripId}`).catch(() => {});
  await expect(page.getByRole("heading", { name: "Not saved for offline" })).toBeVisible();
  await expect(page.getByText("Tile museum")).toHaveCount(0);
});
