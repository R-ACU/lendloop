import { expect, test, type Page } from "@playwright/test";
import { requireClerk, signIn } from "./helpers";

/**
 * Top navigation and phone tab bar: every entry opens its page, the sliding indicator ends
 * on the active entry, and it keeps a gap to the edge of its pill group (never flush).
 */
async function indicator(page: Page, nav: string) {
  await page.waitForTimeout(450); // the indicator slides for 320 ms
  return page.evaluate((sel) => {
    const root = document.querySelector(sel)!;
    const ind = root.querySelector(".seg-ind")!.getBoundingClientRect();
    const act = root.querySelector(".is-active")!.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    return {
      offset: Math.abs(ind.left - act.left) + Math.abs(ind.width - act.width),
      gaps: [ind.left - box.left, ind.top - box.top, box.right - ind.right, box.bottom - ind.bottom],
    };
  }, nav);
}

test("top navigation opens every page with the indicator on the active entry", async ({ page }) => {
  requireClerk();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const nav = page.getByRole("navigation", { name: "Main", exact: true });
  for (const [label, path] of [
    ["Listings", "/listings"],
    ["Requests", "/requests"],
    ["Incoming", "/incoming"],
    ["Admin", "/admin"],
    ["Browse", "/browse"],
  ] as const) {
    await nav.getByRole("link", { name: new RegExp(`^${label}`) }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(nav.getByRole("link", { name: new RegExp(`^${label}`) })).toHaveAttribute("aria-current", "page");
    const ind = await indicator(page, "nav.mainnav");
    expect(ind.offset).toBeLessThan(2);
    for (const gap of ind.gaps) expect(gap).toBeGreaterThanOrEqual(4);
  }
});

test("phone tab bar opens every page with the indicator on the active entry", async ({ page }) => {
  requireClerk();
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const bar = page.getByRole("navigation", { name: "Main (phone)" });
  for (const [label, path] of [
    ["Listings", "/listings"],
    ["Requests", "/requests"],
    ["Incoming", "/incoming"],
    ["You", "/me"],
    ["Home", "/browse"],
  ] as const) {
    await bar.getByRole("link", { name: new RegExp(`^${label}`) }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    const ind = await indicator(page, "nav.tabbar");
    expect(ind.offset).toBeLessThan(2);
    for (const gap of ind.gaps) expect(gap).toBeGreaterThanOrEqual(4);
  }
});
