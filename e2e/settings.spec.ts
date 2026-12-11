import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

test.beforeEach(async ({ context }) => signInAs(context));

const currencyRow = (page: Page) => page.getByRole("button", { name: /Home currency/ });

async function pickCurrency(page: Page, name: string) {
  await currencyRow(page).click();
  const sheet = page.getByRole("dialog", { name: "Home currency" });
  await sheet.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(sheet).toBeHidden();
}

test("home currency persists", async ({ page }, info) => {
  // One saved setting: running this in both projects at once would race.
  test.skip(!info.project.name.endsWith("phone"), "runs once, on phone");
  // Tests share one database with production until per-environment branches
  // exist, so always put the setting back to USD.
  await page.goto("/settings");
  try {
    await pickCurrency(page, "Euro");
    await expect(currencyRow(page)).toContainText("Euro · EUR");
    // Saved, not just shown: it survives a reload once the save has finished.
    await expect(async () => {
      await page.reload();
      await expect(currencyRow(page)).toContainText("Euro · EUR", { timeout: 2000 });
    }).toPass({ timeout: 15_000 });

    await currencyRow(page).click();
    const sheet = page.getByRole("dialog", { name: "Home currency" });
    await expect(sheet.getByRole("button", { name: /^Euro/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  } finally {
    await page.goto("/settings"); // start clean even if a sheet was left open
    await pickCurrency(page, "US Dollar");
    await expect(currencyRow(page)).toContainText("US Dollar · USD");
    // The row updates before the save finishes; reload to be sure USD reached the server.
    await expect(async () => {
      await page.reload();
      await expect(currencyRow(page)).toContainText("US Dollar · USD", { timeout: 2000 });
    }).toPass({ timeout: 15_000 });
  }
});

test("shows the signed-in account and goes back home", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText(`${process.env.OWNER_EMAIL} · Google`)).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL("/");
});

test("settings has no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/settings");
  await expect(currencyRow(page)).toBeVisible();
  await currencyRow(page).click();
  await expect(page.getByRole("dialog", { name: "Home currency" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
