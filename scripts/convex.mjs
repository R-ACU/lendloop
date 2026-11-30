#!/usr/bin/env node
/**
 * Runs the Convex CLI against an anonymous LOCAL deployment (no Convex account needed).
 *
 *   npm run convex             -> convex dev on ports 3250 (API) / 3251 (HTTP actions)
 *   npm run convex -- <args>   -> any other CLI command, e.g. `npm run convex -- run seed:run`
 *
 * With `--env-file <file>` (CONVEX_DEPLOY_KEY, or CONVEX_SELF_HOSTED_URL plus
 * CONVEX_SELF_HOSTED_ADMIN_KEY) the command goes to that deployment instead, e.g. the live demo.
 *
 * CONVEX_CACHE_DIR (optional) moves the downloaded backend binary to another disk
 * (on Windows the CLI otherwise uses %LOCALAPPDATA%\convex) and keeps its temp files next to it.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve("convex/package.json")), "bin", "main.js");

const CLOUD_PORT = process.env.CONVEX_LOCAL_CLOUD_PORT ?? "3250";
const SITE_PORT = process.env.CONVEX_LOCAL_SITE_PORT ?? "3251";

const args = process.argv.slice(2);
const remote = args.some((a) => a === "--env-file" || a.startsWith("--env-file=")) || !!process.env.CONVEX_DEPLOY_KEY;
const env = { ...process.env };
if (!remote) env.CONVEX_AGENT_MODE ??= "anonymous";
if (process.env.CONVEX_CACHE_DIR) {
  env.LOCALAPPDATA = process.env.CONVEX_CACHE_DIR;
  env.XDG_CACHE_HOME = process.env.CONVEX_CACHE_DIR;
  env.CONVEX_TMPDIR ??= join(process.env.CONVEX_CACHE_DIR, "tmp");
}

if (args.length === 0 || args[0] === "dev") {
  const rest = args[0] === "dev" ? args.slice(1) : [];
  args.splice(0, args.length, "dev", "--local-cloud-port", CLOUD_PORT, "--local-site-port", SITE_PORT, ...rest);
}

const child = spawn(process.execPath, [cli, ...args], { stdio: "inherit", env });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
