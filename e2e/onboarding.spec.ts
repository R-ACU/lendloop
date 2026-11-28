import { expect, test } from "@playwright/test";
import { convex, EMAIL, requireClerk, signIn } from "./helpers";

/**
 * First sign-in: the three-step welcome shows until it is completed. Skipping hides it for this
 * session only. The test user gets their onboarding cleared first (seed:resetOnboarding, dev only)
 * and ends with the same block and name as before, so the other specs see the same data.
 */
test.describe.configure({ mode: "serial" });
test.beforeEach(() => requireClerk());

test("onboarding: skip for this session, then pick a block and finish", async ({ page }) => {
  convex("run", "seed:resetOnboarding", JSON.stringify({ email: EMAIL }));
  await signIn(page);
  const sheet = page.getByRole("dialog", { name: "Welcome to LendLoop" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "borrow from next door." })).toBeVisible();

  // Skipped: gone for this session, back in the next one.
  await sheet.getByRole("button", { name: "Skip for now" }).click();
  await expect(sheet).toBeHidden();
  await page.reload();
  await expect(page.locator(".user .uname")).toHaveText(/\S/, { timeout: 20_000 });
  await page.waitForTimeout(800);
  await expect(sheet).toBeHidden();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(sheet).toBeVisible({ timeout: 20_000 });

  // Escape counts as "not now" too, like a click outside.
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(sheet).toBeVisible({ timeout: 20_000 });

  await sheet.getByRole("button", { name: "Next" }).click();
  await expect(sheet.getByRole("heading", { name: "pick your block." })).toBeVisible();
  await expect(sheet).toContainText("Neighbours see your block, never your address. We never ask for it.");
  await expect(sheet.getByRole("radio")).toHaveCount(6);
  await sheet.getByRole("radio", { name: "Old Town" }).check();
  await sheet.getByRole("button", { name: "Next" }).click();

  await expect(sheet.getByRole("heading", { name: "say hi." })).toBeVisible();
  const name = sheet.getByLabel("First name");
  const before = await name.inputValue();
  expect(before.length).toBeGreaterThan(0);
  await name.fill("");
  await sheet.getByRole("button", { name: "Start browsing" }).click();
  await expect(sheet.getByRole("alert")).toContainText("first name");
  await name.fill(before);
  await sheet.getByRole("button", { name: "Start browsing" }).click();
  await expect(sheet).toBeHidden();

  // Done for good: a new session does not ask again.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.locator(".user .uname")).toHaveText(before, { timeout: 20_000 });
  await page.waitForTimeout(800);
  await expect(sheet).toBeHidden();
});
