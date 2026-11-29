import { expect, test, type Page } from "@playwright/test";
import { requireClerk, signIn } from "./helpers";

/**
 * Top navigation and phone tab bar: every entry opens its page, the sliding indicator ends
 * on the active entry, and it keeps a gap to the edge of its pill group (never flush).
 */
async function indicator(page: Page, nav: string) {
  await page.waitForTimeout(450); // the indicator slides for 220 ms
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

/**
 * Regression: the indicator glides from the old to the new entry instead of jumping. Samples its
 * left edge every frame until 500 ms after `go` and expects several positions between start and end.
 * (A ResizeObserver on the indicator itself once snapped it to the end after one frame.)
 */
async function expectGlide(page: Page, nav: string, go: () => Promise<unknown>) {
  await page.waitForTimeout(450);
  await page.evaluate((sel) => {
    const w = window as unknown as { __glide: number[]; __glideStop?: boolean };
    w.__glide = [];
    w.__glideStop = false;
    const tick = () => {
      const bar = document.querySelector(sel)?.querySelector(".seg-ind");
      if (bar) w.__glide.push(bar.getBoundingClientRect().left);
      if (!w.__glideStop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, nav);
  await go();
  await page.waitForTimeout(500);
  const lefts = await page.evaluate(() => {
    const w = window as unknown as { __glide: number[]; __glideStop?: boolean };
    w.__glideStop = true;
    return w.__glide;
  });
  const from = lefts[0];
  const to = lefts[lefts.length - 1];
  expect(Math.abs(to - from), `left positions: ${lefts.map(Math.round).join(", ")}`).toBeGreaterThan(20);
  const between = lefts.filter((l) => Math.min(from, to) + 2 < l && l < Math.max(from, to) - 2);
  expect(between.length, `left positions: ${lefts.map(Math.round).join(", ")}`).toBeGreaterThanOrEqual(3);
}

test("top navigation indicator glides on clicks, back and forward, and the Ctrl K palette", async ({ page }) => {
  requireClerk();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const nav = page.getByRole("navigation", { name: "Main", exact: true });
  for (const label of ["Listings", "Requests", "Incoming", "Browse"]) {
    await expectGlide(page, "nav.mainnav", () => nav.getByRole("link", { name: new RegExp(`^${label}`) }).click());
    await expect(nav.getByRole("link", { name: new RegExp(`^${label}`) })).toHaveAttribute("aria-current", "page");
  }
  await expectGlide(page, "nav.mainnav", () => page.goBack());
  await expect(page).toHaveURL(/\/incoming$/);
  await expectGlide(page, "nav.mainnav", () => page.goForward());
  await expect(page).toHaveURL(/\/browse$/);
  await expectGlide(page, "nav.mainnav", async () => {
    await page.keyboard.press("Control+k");
    await page.getByRole("textbox", { name: "Search" }).fill("My requests");
    await page.getByRole("option", { name: /My requests/ }).click();
  });
  await expect(page).toHaveURL(/\/requests$/);
});

test("phone tab bar indicator glides between entries", async ({ page }) => {
  requireClerk();
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const bar = page.getByRole("navigation", { name: "Main (phone)" });
  for (const label of ["Listings", "Incoming", "Home"]) {
    await expectGlide(page, "nav.tabbar", () => bar.getByRole("link", { name: new RegExp(`^${label}`) }).click());
  }
  await expectGlide(page, "nav.tabbar", () => page.goBack());
  await expect(page).toHaveURL(/\/incoming$/);
});

for (const [name, size] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`account menu switches light and dark (${name})`, async ({ page }) => {
    requireClerk();
    await page.setViewportSize(size);
    await signIn(page);
    await expect(page.getByRole("button", { name: "Switch light or dark" })).toHaveCount(0);
    const user = page.locator(".user").first();
    await user.click();
    const menu = page.getByRole("menu", { name: "Account" });
    await expect(menu.getByRole("menuitem").nth(0)).toHaveText("Your page");
    await menu.getByRole("menuitem", { name: "Dark mode" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    // The menu stays open and now offers the way back.
    await expect(menu.getByRole("menuitem", { name: "Light mode" })).toBeVisible();
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    // Keyboard: open with Enter, arrow down to the theme entry, Enter switches, Escape closes.
    await page.locator(".user .uname").waitFor({ state: "attached" });
    await user.focus();
    await page.keyboard.press("Enter");
    const items = menu.getByRole("menuitem");
    const labels = await items.allInnerTexts();
    const at = labels.indexOf("Light mode");
    expect(at).toBeGreaterThan(0);
    expect(labels[at + 1]).toBe("Sign out");
    for (let i = 0; i < at; i++) await page.keyboard.press("ArrowDown");
    await expect(items.nth(at)).toHaveClass(/kb/);
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(menu.getByRole("menuitem", { name: "Dark mode" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".dd.open")).toHaveCount(0);
  });
}
