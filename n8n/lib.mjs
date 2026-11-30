/**
 * Shared helpers for the n8n scripts (setup, demo, CI smoke test). Plain Node, no dependencies.
 */
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

export const N8N_DIR = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(N8N_DIR, "..");
export const WORKFLOW_DIR = join(N8N_DIR, "workflows");

/** Version of the npx path; docker-compose.yml pins the same image tag. */
export const N8N_VERSION = "2.49.5";

export const WORKFLOWS = {
  notify: { id: "lendloopNotify01", file: "request-notification.json", publish: true },
  overdue: { id: "lendloopOverdue1", file: "overdue-reminders.json", publish: true },
  errors: { id: "lendloopErrors01", file: "error-handler.json", publish: true },
};
export const WEBHOOK_PATH = "lendloop/request-notification";

export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const EVENT_ID_HEADER = "X-LendLoop-Event-Id";

/** Loads .env.local, then .env, without overriding variables that are already set. */
export function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const path = join(ROOT, file);
    if (!existsSync(path)) continue;
    for (const [name, value] of Object.entries(parseEnv(readFileSync(path, "utf8")))) {
      if (process.env[name] === undefined) process.env[name] = value;
    }
  }
}

export function need(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing (set it in .env.local or the environment)`);
  return value;
}

export const nowSeconds = () => String(Math.floor(Date.now() / 1000));

/** `v1=<hex HMAC-SHA256>` over `${timestamp}.${rawBody}` (same scheme as convex/lib/hmac.ts). */
export function signBody(secret, timestamp, rawBody) {
  return `v1=${createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest("hex")}`;
}

/** `v1=<hex HMAC-SHA256>` over `${timestamp}.GET ${path}`. */
export function signGet(secret, timestamp, path) {
  return `v1=${createHmac("sha256", secret).update(`${timestamp}.GET ${path}`).digest("hex")}`;
}

/** POST a JSON body signed like Convex signs its webhook calls. */
export async function signedPost(url, body, secret, { timestamp = nowSeconds(), tamper = (s) => s, headers = {} } = {}) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      [TIMESTAMP_HEADER]: timestamp,
      [SIGNATURE_HEADER]: signBody(secret, timestamp, raw),
      ...headers,
    },
    body: tamper(raw),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: response.status, json, text };
}

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function waitFor(check, { timeoutMs = 60_000, intervalMs = 1000, what = "condition" } = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      const result = await check();
      if (result) return result;
    } catch {
      /* not yet */
    }
    if (Date.now() > until) throw new Error(`Timed out waiting for ${what}`);
    await sleep(intervalMs);
  }
}

/**
 * How to call `npx` without a shell: node + npm's npx-cli.js when it can be found (no argument
 * concatenation through cmd.exe on Windows), otherwise plain `npx` through the shell.
 */
export function npxCommand() {
  const base = dirname(process.execPath);
  for (const candidate of [join(base, "node_modules", "npm", "bin", "npx-cli.js"), join(base, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js")]) {
    if (existsSync(candidate)) return { command: process.execPath, prefix: [candidate], shell: false };
  }
  return { command: "npx", prefix: [], shell: process.platform === "win32" };
}

/** Runs a command, returns { code, stdout, stderr }. Output is streamed unless quiet. */
export function exec(command, args, { env = process.env, cwd = ROOT, quiet = false, shell = process.platform === "win32" } = {}) {
  return new Promise((done) => {
    const child = spawn(command, args, { env, cwd, shell, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (!quiet) process.stdout.write(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (!quiet) process.stderr.write(chunk);
    });
    // A command that cannot start (missing binary) resolves as a failure instead of crashing the
    // process, so callers' `finally` blocks still run (setup deletes its credentials file there).
    child.on("error", (error) => done({ code: 127, stdout, stderr: `${stderr}${error.message}\n` }));
    child.on("exit", (code) => done({ code: code ?? 1, stdout, stderr }));
  });
}
