import { expect, test } from "@playwright/test";
import { parseDemoAccounts } from "../src/lib/demoLogin";
import { setMode } from "./helpers";

/**
 * "Demo access" of the public live demo. Runs only when the app under test was built with
 * DEMO_LOGIN_ACCOUNTS and the same value is exported for Playwright, e.g.
 *   DEMO_LOGIN_ACCOUNTS="Alex|lender, admin|alex+clerk_test@example.com;Sam|borrower|sam+clerk_test@example.com"
 * Each button must sign in through Clerk's normal email-code flow and land in the app.
 */
const accounts = parseDemoAccounts(process.env.DEMO_LOGIN_ACCOUNTS, process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

test.beforeEach(() => {
  test.skip(accounts.length === 0, "DEMO_LOGIN_ACCOUNTS is not set (live demo only)");
});

for (const account of accounts) {
  test(`demo access: "${account.name}" signs in through Clerk`, async ({ page }) => {
    await page.goto("/sign-in");
    const box = page.getByRole("region", { name: "Demo access" });
    await expect(box).toBeVisible();
    await box.getByRole("button", { name: `${account.name} (${account.role})` }).click();
    await expect(page).toHaveURL(/\/browse/, { timeout: 20_000 });
    await expect(page.locator(".user .uname")).toHaveText(account.name, { timeout: 20_000 });
  });
}

for (const [width, height, mode] of [[390, 844, "dark"], [360, 740, "light"], [1440, 900, "light"], [1440, 900, "dark"]] as const) {
  test(`demo access fits ${width} px in ${mode} mode, names and roles in full`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await setMode(page, mode);
    await page.goto("/sign-in");
    const box = page.getByRole("region", { name: "Demo access" });
    await expect(box).toBeVisible();
    const buttons = box.getByRole("button");
    await expect(buttons).toHaveCount(accounts.length);
    for (const button of await buttons.all()) {
      const rect = (await button.boundingBox())!;
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    }
    // No ellipsis: "lender, admin" was cut to "lender, ad…" in two columns.
    const cut = await box.locator(".demo-who b, .demo-who span").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
    expect(cut).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await context.close();
  });
}
