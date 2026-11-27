import { clerkSetup } from "@clerk/testing/playwright";
import { test as setup } from "@playwright/test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { convex, EMAIL, hasClerk, signIn } from "./helpers";

/**
 * Fresh demo data for the signed-in flows: reseed the local Convex deployment, sign the test user
 * in once (creates their row via users.store), give them Alex's tools and loans and the admin role.
 * Needs ALLOW_SEED=true on the deployment. Skipped without Clerk keys.
 */
setup("prepare Clerk and demo data", async ({ page }) => {
  setup.skip(!hasClerk, "CLERK_SECRET_KEY and E2E_CLERK_USER_EMAIL are not set");
  setup.setTimeout(240_000);
  await clerkSetup();

  const root = process.cwd();
  const seeded = spawnSync(process.execPath, [path.join(root, "scripts", "seed.mjs"), "--reset"], { cwd: root, encoding: "utf8" });
  if (seeded.status !== 0) throw new Error(`seed failed: ${seeded.stderr || seeded.stdout}`);

  await signIn(page);
  convex("run", "seed:attachMe", JSON.stringify({ email: EMAIL }));
  convex("run", "admin:grantAdmin", JSON.stringify({ email: EMAIL }));
});
