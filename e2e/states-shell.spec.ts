import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";
import { clearFailures, failSections } from "./faults";

// States pass (#27) for the shell: map error, long content (S-Long), zoom and focus.
const sql = neon(process.env.DATABASE_URL!);
const LONG = "Grandma’s 90th + the great Scandinavian rail adventure (Oslo, Stockholm, Copenhagen)";
const NAMES = [
  "Me",
  "Alex",
  "Priya",
  "Jordan",
  "Sam",
  "Marisol",
  "Theo",
  "Ana",
  "Kenji",
  "Rui",
  "Beatriz",
  "Olu",
];
// Past trips in other years, so the year bar has 2022–2028 (S-Long "many years").
const FILLER_YEARS = [2022, 2023, 2024, 2025, 2028];
let tripIds: string[] = [];
let tag = "";
let tripId = "";
let title = "";

test.beforeEach(async ({ context }, info) => {
  await signInAs(context);
  tag = `${info.project.name} ${Date.now().toString(36)}`;
  title = `E2E ${tag} ${LONG}`;
  const destinations = JSON.stringify([
    { name: "Oslo, Norway" },
    { name: "Stockholm, Sweden" },
    { name: "Copenhagen, Denmark" },
  ]);
  const [trip] = await sql`
    insert into trip (title, destinations, start_date, end_date, year, time_zone)
    values (${title}, ${destinations}::jsonb, '2027-08-03', '2027-08-24', 2027, 'Europe/Oslo')
    returning id`;
  tripId = trip.id;
  tripIds = [tripId];
  for (const [i, name] of NAMES.entries()) {
    await sql`
      insert into traveler (trip_id, name, is_me, sort_order, color_index)
      values (${tripId}, ${name}, ${i === 0}, ${i}, ${i})`;
  }
  for (const y of FILLER_YEARS) {
    const [t] = await sql`
      insert into trip (title, start_date, end_date, year, time_zone)
      values (${`E2E ${tag} filler ${y}`}, ${`${y}-05-01`}, ${`${y}-05-04`}, ${y}, 'UTC')
      returning id`;
    tripIds.push(t.id);
  }
});

test.afterEach(async () => {
  for (const id of tripIds) await sql`delete from trip where id = ${id}`;
});

async function shot(page: Page, name: string) {
  if (process.env.SHOT) {
    await page.screenshot({
      path: `${process.env.SHOT}/${test.info().project.name}-${name}.png`,
      fullPage: true,
    });
  }
}

/** Nothing sticks out sideways: the page never scrolls horizontally. */
async function expectNoSidewaysScroll(page: Page) {
  const { scroll, width, wide } = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    // The widest offenders, to say what to fix.
    const wide = [...document.querySelectorAll("body *")]
      .filter((el) => {
        if (el.getBoundingClientRect().right <= width + 1) return false;
        // Inside a sideways scroller or a clip is fine; only the page itself mustn't scroll.
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflowX !== "visible") return false;
        }
        return true;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 80))
      .slice(0, 5);
    return { scroll: document.documentElement.scrollWidth, width, wide };
  });
  expect.soft(scroll, `${page.url()}: ${wide.join(" | ")}`).toBeLessThanOrEqual(width);
}

/** S-Long is drawn at 390px; Playwright's phone is a little wider. */
async function phoneWidth(page: Page) {
  if (test.info().project.name === "phone") await page.setViewportSize({ width: 390, height: 844 });
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const found = results.violations.map((v) => `${v.id}: ${v.nodes.length}`);
  const where = results.violations.flatMap((v) =>
    v.nodes.slice(0, 3).map((n) => n.failureSummary?.split("\n")[1] + " @ " + n.target.join(" ")),
  );
  expect(found, where.join("\n")).toEqual([]);
}

test("map load error shows Retry and recovers", async ({ page, context }) => {
  await failSections(context, ["map"]);
  await page.goto(`/trips/${tripId}/map`);
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t load the map" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Check your connection and try again.");
  // The trip header and tabs stay, so the rest of the trip is a tap away.
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Trip sections" });
  await expect(tabs.getByRole("link", { name: "Map" })).toHaveAttribute("aria-current", "page");
  await shot(page, "map-error");
  await axe(page);

  await clearFailures(context);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Nothing on the map yet" })).toBeVisible();
  await expect(alert).toBeHidden();
});

test("long title, 12 travelers and many years fit (S-Long)", async ({ page }, info) => {
  await phoneWidth(page);
  const phone = info.project.name === "phone";

  // Trip header: the full title is the heading; the phone clamps it to two lines.
  await page.goto(`/trips/${tripId}`);
  const h1 = page.getByRole("heading", { level: 1, name: title });
  await expect(h1).toBeVisible();
  const box = (await h1.boundingBox())!;
  const lineHeight = await h1.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  if (phone) expect(box.height).toBeLessThanOrEqual(lineHeight * 2 + 1);
  const travelers = page.getByRole("img", { name: /^Me, Alex, Priya/ }).filter({ visible: true });
  await expect(travelers).toContainText(phone ? "+10" : "+8");
  await expect(
    page.getByRole("link", { name: "Trip settings" }).filter({ visible: true }),
  ).toBeInViewport();
  const tabs = page.getByRole("navigation", { name: "Trip sections" });
  for (const name of ["Itinerary", "Ideas", "Costs", "Map"]) {
    await expect(tabs.getByRole("link", { name })).toBeInViewport();
  }
  await expectNoSidewaysScroll(page);
  await shot(page, "long-trip");
  await axe(page);

  // Year view: the card clamps the title to three lines; the year bar opens on 2027.
  await page.goto("/year/2027");
  const card = page.getByRole("link", { name: /Grandma’s 90th/ }).filter({ hasText: tag });
  await expect(card).toBeVisible();
  const cardTitle = card.locator(".pinmeta strong");
  const cardLines = await cardTitle.evaluate(
    (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
  );
  expect(Math.round(cardLines)).toBeLessThanOrEqual(3);
  await expect(card.getByRole("img", { name: /^Me, Alex/ })).toContainText("+8");
  const years = page.getByRole("navigation", { name: "Years" });
  for (const y of [2022, 2028]) {
    await expect(years.getByRole("link", { name: String(y) })).toBeAttached();
  }
  await expect(years.getByRole("link", { name: "2027" })).toBeInViewport();
  await expectNoSidewaysScroll(page);
  await shot(page, "long-year");
  await axe(page);

  // Home lists it too, with the same card.
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: /Grandma’s 90th/ }).filter({ hasText: tag }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);
  await shot(page, "long-home");
  await axe(page);
});

test("at 200% zoom nothing scrolls sideways and focus stays visible", async ({ page }, info) => {
  // 200% zoom: half the CSS viewport (390×844 → 195×422; 1440×900 → 720×450), as a browser does.
  const base = info.project.name === "phone" ? { width: 390, height: 844 } : page.viewportSize()!;
  await page.setViewportSize({ width: base.width / 2, height: base.height / 2 });

  for (const path of [
    "/",
    `/trips/${tripId}`,
    `/trips/${tripId}/ideas`,
    `/trips/${tripId}/costs`,
    `/trips/${tripId}/map`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    // Loaded, not the skeleton.
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0, { timeout: 15_000 });
    await expectNoSidewaysScroll(page);
    await shot(page, `zoom${path.replace(/\/trips\/[^/]+/, "-trip").replace(/\//g, "-")}`);
  }

  // Keyboard: every stop in the trip shell shows the focus ring.
  await page.goto(`/trips/${tripId}`);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      return { tag: el.tagName, style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    // Skip the dev-only Next.js overlay.
    if (!ring || ring.tag === "NEXTJS-PORTAL") continue;
    expect(ring.style, `${ring.tag} #${i}`).not.toBe("none");
    expect(ring.width).toBeGreaterThanOrEqual(2);
  }
});
