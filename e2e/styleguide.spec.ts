import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

test.beforeEach(async ({ context }) => signInAs(context));

test.describe("styleguide", () => {
  test("renders the visual system", async ({ page }) => {
    await page.goto("/styleguide");
    await expect(page.getByRole("heading", { name: "Warm travel journal" })).toBeVisible();
    await expect(page.getByText("Restaurant", { exact: true })).toBeVisible();
  });

  test("has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/styleguide");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      // Passport stamps are aria-hidden decoration, faded on purpose; WCAG 1.4.3 exempts them.
      .exclude(".pstamp")
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test("delete-trip dialog needs the trip name", async ({ page }) => {
    await page.goto("/styleguide");
    await expect(page.locator("dialog:visible")).toHaveCount(0);
    await page.getByRole("button", { name: "Delete a trip" }).click();
    const dialog = page.getByRole("dialog", { name: /Delete “Portugal with the Crew”/ });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Delete trip" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Trip name").fill("Portugal with the Crew");
    await dialog.getByRole("button", { name: "Delete trip" }).click();
    await expect(dialog).toBeHidden();
  });
});
