import { expect, test, type Page } from "@playwright/test";
import { hasClerk } from "./helpers";

/** Signed-out pages. Need a running app with Clerk keys (real ones, or placeholders with E2E_PUBLIC=1). */
test.describe("public page", () => {
  test.skip(!hasClerk && !process.env.E2E_PUBLIC, "no Clerk keys configured for the running app");

  const OWNERS = /\b(Maya|Jonas|Priya|Tom|Lea|Sam|Alex)\b/;
  const AREAS = /overdue|Back |Available|Canal Side|North Palms|Hibiscus Row|Lake Loop|Old Town|Bayview/;

  /** The live list: no owner, no photo of a listing, no availability, no area. */
  async function expectNamesAndCategoriesOnly(page: Page) {
    const list = page.getByRole("list", { name: "Listed tools" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    await expect(list.locator("img")).toHaveCount(0);
    for (const text of await list.getByRole("listitem").allInnerTexts()) expect(text).not.toMatch(OWNERS);
    await expect(list).not.toContainText(AREAS);
    return list;
  }

  test("shows LendLoop, the tagline and only name and category of the newest tools", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "LendLoop home" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Borrow what you need.");
    const list = await expectNamesAndCategoriesOnly(page);
    // Default row: the six most recently listed tools under "Just listed".
    await expect(list.getByRole("listitem")).toHaveCount(6);
    await expect(page.locator(".lp-sh-lab")).toHaveText(/just listed/i);
    const total = Number(await page.getByTestId("tool-count").innerText());
    expect(total).toBeGreaterThanOrEqual(6);
    // The pill counts add up to the live total.
    const counts = await page.locator(".lp-cp[data-cat] .lp-cpn").allTextContents(); // folded pills included
    expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(total);
  });

  test("a category pill shows that category's names and goes back to the newest", async ({ page }) => {
    await page.goto("/");
    await page.locator("#tools").scrollIntoViewIfNeeded();
    const pill = page.locator(".lp-cp[data-cat]").first();
    await expect(pill).toBeVisible();
    const count = Number(await pill.locator(".lp-cpn").innerText());
    const label = (await pill.innerText()).replace(/\d+\s*$/, "").trim();
    await pill.click();
    await expect(pill).toHaveAttribute("aria-pressed", "true");
    const list = await expectNamesAndCategoriesOnly(page);
    await expect(list.getByRole("listitem")).toHaveCount(count);
    await expect(page.locator(".lp-sh-lab")).toContainText(`${label} · ${count} free`);
    // Every name on the shelf now carries the picked category.
    const categories = await list.locator(".lp-ti > span").allInnerTexts();
    expect(new Set(categories).size).toBe(1);
    await page.getByRole("button", { name: "Back to just listed" }).click();
    await expect(pill).toHaveAttribute("aria-pressed", "false");
    await expect(pill).toBeFocused();
    await expect(list.getByRole("listitem")).toHaveCount(6);
    // Escape also clears the pick.
    await pill.click();
    await expect(pill).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(pill).toHaveAttribute("aria-pressed", "false");
  });

  test("the FAQ opens one answer at a time, keeps its icon and answers stay inert while closed", async ({ page }) => {
    await page.goto("/");
    const faq = page.locator("#faq");
    await faq.scrollIntoViewIfNeeded();
    const first = faq.getByRole("button", { name: "Is lending really free?" });
    const second = faq.getByRole("button", { name: "What if something breaks?" });
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(second).toHaveAttribute("aria-expanded", "false");
    await expect(faq.getByRole("region", { name: "Is lending really free?" })).toContainText("No fees, no deposits");
    await expect(faq.locator(".lp-qa").nth(1).locator(".lp-a")).toHaveAttribute("inert", "");

    await second.click();
    await expect(second).toHaveAttribute("aria-expanded", "true");
    await expect(first).toHaveAttribute("aria-expanded", "false");
    // A mouse click shows no focus ring.
    expect(await second.evaluate((el) => el.matches(":focus-visible"))).toBe(false);
    await expect(faq.getByRole("region", { name: "What if something breaks?" })).toBeVisible();
    // The plus/x stays visible: open, closed, hovered.
    for (const button of [first, second]) await expect(button.locator(".lp-pm svg")).toBeVisible();
    await first.hover();
    await expect(first.locator(".lp-pm svg")).toBeVisible();
    // Closing the open one leaves all closed; the answer height animates back to 0.
    await second.click();
    await expect(second).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await faq.locator(".lp-qa").nth(1).locator(".lp-a").boundingBox())?.height).toBeLessThan(1);
    // Keyboard: Enter opens, the focus ring shows only for keyboard focus.
    await page.keyboard.press("Shift+Tab");
    await expect(first).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("aria-expanded", "true");
    expect(await first.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  });

  test("the sign-in button leads to the Clerk sign-in page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Sign in to lend or borrow" }).first().click();
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByRole("heading", { name: "Sign in to lend or borrow" })).toBeVisible();
  });

  test("app pages send signed-out visitors to sign in", async ({ page }) => {
    for (const path of ["/browse", "/listings", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
    }
  });

  test("dark mode toggle persists", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Switch light or dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("reduced motion shows every section in its final place", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.locator("#faq").scrollIntoViewIfNeeded();
    await expect(page.locator(".lp-wait")).toHaveCount(0);
    const moved = await page.locator(".lp-ly").evaluateAll((els) => els.filter((el) => (el as SVGElement).style.transform).length);
    expect(moved).toBe(0);
    await ctx.close();
  });
});
