import { expect, test } from "@playwright/test";
import { hasClerk } from "./helpers";

/** Signed-out pages. Need a running app with Clerk keys (real ones, or placeholders with E2E_PUBLIC=1). */
test.describe("public page", () => {
  test.skip(!hasClerk && !process.env.E2E_PUBLIC, "no Clerk keys configured for the running app");

  test("shows LendLoop, the tagline and only name and category of listed tools", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "LendLoop home" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Borrow what you need.");
    const list = page.getByRole("list", { name: "Listed tools" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    // Data minimisation: no owner names, no photos of listings, no availability, no area.
    await expect(list.locator("img")).toHaveCount(0);
    const owners = /\b(Maya|Jonas|Priya|Tom|Lea|Sam)\b/;
    for (const text of await list.getByRole("listitem").allInnerTexts()) expect(text).not.toMatch(owners);
    await expect(list).not.toContainText(/overdue|Back |Available|Canal Side|North Palms|Hibiscus Row|Lake Loop|Old Town|Bayview/);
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
});
