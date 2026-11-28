import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import path from "node:path";

/** Signed-in specs need real Clerk dev keys and a test user; without them they are skipped. */
export const hasClerk = !!process.env.CLERK_SECRET_KEY && !!process.env.E2E_CLERK_USER_EMAIL;
export const EMAIL = process.env.E2E_CLERK_USER_EMAIL ?? "";

export function requireClerk() {
  test.skip(!hasClerk, "CLERK_SECRET_KEY and E2E_CLERK_USER_EMAIL are not set");
}

/** Signs the test user in through Clerk's testing token flow (no password in the repo). */
export async function signIn(page: Page, path = "/browse") {
  // The public landing does not load Clerk at all (see AuthProviders), so sign in from /sign-in.
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: EMAIL });
  await page.goto(path);
  await expect(page.getByRole("button", { name: /member|admin/i }).first()).toBeVisible();
  // The account row exists once Convex accepted the token and users.store ran: the menu shows the name.
  await expect(page.locator(".user .uname")).toHaveText(/\S/, { timeout: 20_000 });
}

/** Runs a Convex CLI command against the local dev deployment (internal functions, seed). */
export function convex(...args: string[]): string {
  const root = process.cwd();
  const result = spawnSync(process.execPath, [path.join(root, "scripts", "convex.mjs"), ...args], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`convex ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
  return result.stdout;
}

/** Puts the app into light or dark mode before the first paint. */
export async function setMode(page: Page, mode: "light" | "dark") {
  await page.addInitScript((m) => localStorage.setItem("lendloop-mode", m), mode);
}
