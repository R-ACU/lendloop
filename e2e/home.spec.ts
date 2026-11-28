import { expect, test } from "@playwright/test";
import { requireClerk, signIn } from "./helpers";

/** Members can still open the landing page; only /sign-in sends them straight into the app. */
test.beforeEach(() => requireClerk());

test("a signed-in member reaches the landing from the account menu and stays there", async ({ page }) => {
  await signIn(page);
  await page.locator(".user").first().click();
  await page.getByRole("menuitem", { name: "LendLoop home" }).click();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
  await expect(page.getByRole("heading", { name: /available/i }).first()).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
});

test("a signed-in member opening /sign-in lands in the app", async ({ page }) => {
  await signIn(page);
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/browse/);
});
