import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running app (default http://127.0.0.1:3240, `npm run build && npm start`).
 * Signed-in flows use Clerk's testing helpers and need real Clerk dev keys plus a test user:
 *   CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY (also in .env.local), E2E_CLERK_USER_EMAIL.
 * Without CLERK_SECRET_KEY those specs are skipped. Headless only.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:3240",
    headless: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /global\.setup\.ts/ },
    {
      name: "app",
      testMatch: /.*\.spec\.ts/,
      testIgnore: /(screens|story)\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "screens",
      testMatch: /screens\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // README "See both sides of a loan": stills and recordings into data/story/ (npm run story).
      name: "story",
      testMatch: /story\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
