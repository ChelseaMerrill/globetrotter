import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInAs } from "./auth";

test.describe("signed out", () => {
  test("pages redirect to sign-in", async ({ page }) => {
    for (const path of ["/", "/styleguide", "/year/2027"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
    }
    await expect(page.getByRole("heading", { level: 1, name: "Globetrotter" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("rejected account sees the private-app message", async ({ page }) => {
    await page.goto("/sign-in?error=AccessDenied");
    const alert = page.getByRole("alert").filter({ hasText: "This app is private." });
    await expect(alert).toContainText("That account isn’t allowed.");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .exclude(".pstamp") // decorative, aria-hidden
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test("no session is exposed", async ({ request }) => {
    const res = await request.get("/api/auth/session");
    expect(await res.json()).toBeNull();
  });
});

test.describe("signed in", () => {
  test("owner can open the app and sign out", async ({ page, context }) => {
    await signInAs(context);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
    // "New trip" with trips, "Plan a trip" on first use: either way, one visible way in.
    await expect(
      page.locator('a[href="/trips/new"]').filter({ visible: true }).first(),
    ).toBeVisible();

    await page.goto("/sign-in");
    await expect(page).toHaveURL("/");

    await page.goto("/settings");
    await expect(page.getByText(`${process.env.OWNER_EMAIL} · Google`)).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("a valid session for another account is refused", async ({ page, context }) => {
    await signInAs(context, "someone-else@example.com");
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
