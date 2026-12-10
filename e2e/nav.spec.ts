import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

test.beforeEach(async ({ context }) => signInAs(context));

const year = String(new Date().getFullYear());

test("Home and the current year are always in the bar", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Years" });
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: year })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Add year" })).toBeVisible();
});

test("a year tab opens that year and becomes current", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Years" });
  await nav.getByRole("link", { name: year }).click();
  await expect(page).toHaveURL(`/year/${year}`);
  await expect(page.getByRole("heading", { level: 1, name: year })).toBeVisible();
  await expect(nav.getByRole("link", { name: year })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
});

test("settings is one tap away", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "App settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "App settings" })).toBeVisible();
});

test("add year rejects an out-of-range year without saving", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add year" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a year" });
  await dialog.getByLabel("Year").fill("1800");
  await dialog.getByRole("button", { name: "Add year" }).click();
  await expect(dialog.getByText("Enter a year between 1950 and 2100.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("a bad year in the URL shows not found", async ({ page }) => {
  // Streamed pages keep a 200 status; the not-found screen is what matters here.
  await page.goto("/year/abcd");
  await expect(page.getByRole("heading", { name: "Off the map" })).toBeVisible();
});

test("app shell has no WCAG A/AA violations", async ({ page }) => {
  await page.goto(`/year/${year}`);
  await expect(page.getByRole("navigation", { name: "Years" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
