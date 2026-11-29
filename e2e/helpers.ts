import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import path from "node:path";

/** Signed-in specs need real Clerk dev keys and a test user; without them they are skipped. */
export const hasClerk = !!process.env.CLERK_SECRET_KEY && !!process.env.E2E_CLERK_USER_EMAIL;
export const EMAIL = process.env.E2E_CLERK_USER_EMAIL ?? "";
/**
 * A second Clerk dev test user who takes over the seed persona "Sam" (global.setup.ts creates it
 * through the Clerk Backend API if it is missing), so both sides of a loan can be signed in.
 */
export const BORROWER_EMAIL = process.env.E2E_CLERK_BORROWER_EMAIL ?? "sam+clerk_test@example.com";

export function requireClerk() {
  test.skip(!hasClerk, "CLERK_SECRET_KEY and E2E_CLERK_USER_EMAIL are not set");
}

/** Signs a test user (default: the main one) in through Clerk's testing token flow (no password in the repo). */
export async function signIn(page: Page, path = "/browse", emailAddress = EMAIL) {
  // The public landing does not load Clerk at all (see AuthProviders), so sign in from /sign-in.
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress });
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

/** Makes sure a Clerk dev test user exists (Backend API, dev instance only). Test e-mails end in +clerk_test. */
export async function ensureClerkUser(email: string, firstName: string) {
  if (!/\+clerk_test@/.test(email)) throw new Error("Only Clerk test addresses (+clerk_test) are created automatically.");
  const headers = { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "Content-Type": "application/json" };
  const found = await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(email)}`, { headers });
  if (!found.ok) throw new Error(`Clerk user lookup failed: HTTP ${found.status}`);
  if (((await found.json()) as unknown[]).length > 0) return;
  const created = await fetch("https://api.clerk.com/v1/users", {
    method: "POST",
    headers,
    body: JSON.stringify({ email_address: [email], first_name: firstName, skip_password_requirement: true }),
  });
  if (!created.ok) throw new Error(`Clerk user creation failed: HTTP ${created.status} ${(await created.text()).slice(0, 200)}`);
}
