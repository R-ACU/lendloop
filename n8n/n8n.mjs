#!/usr/bin/env node
/**
 * Local n8n for LendLoop (no Docker needed; Node 24).
 *
 *   node n8n/n8n.mjs start        start n8n on 127.0.0.1:5700, data in .n8n/ (gitignored)
 *   node n8n/n8n.mjs setup        import both signing secrets as n8n credentials and the three
 *                                 workflows, then publish (activate) them. Run while n8n is stopped.
 *                                 With LENDLOOP_SMTP_HOST set it also imports an SMTP credential;
 *                                 without it the optional "Send e-mail (SMTP)" nodes are left out.
 *   node n8n/n8n.mjs convex-env   point the local Convex deployment at the n8n webhook
 *                                 (N8N_REQUEST_WEBHOOK_URL)
 *   node n8n/n8n.mjs run-overdue  run "LendLoop: Overdue reminders" once now (n8n CLI, works while
 *                                 the n8n server is running)
 *   node n8n/n8n.mjs demo         end-to-end proof against running Convex + n8n (see docs/N8N.md)
 *   node n8n/n8n.mjs export       write the workflows from n8n back to n8n/workflows/*.json
 *                                 (after editing them in the n8n editor)
 *   node n8n/n8n.mjs cli <args>   any other n8n CLI command with the same environment
 *
 * Secrets never go into workflow JSON or into n8n's process environment. `setup` writes them to
 * a temporary credentials file, lets n8n import (and encrypt) it, and deletes the file again.
 *
 * In Docker (docker-compose.yml) the same script runs with N8N_BIN=n8n inside the official image.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  EVENT_ID_HEADER,
  N8N_VERSION,
  ROOT,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  WEBHOOK_PATH,
  WORKFLOWS,
  WORKFLOW_DIR,
  exec,
  loadEnv,
  need,
  nowSeconds,
  npxCommand,
  signGet,
  signedPost,
  sleep,
  waitFor,
} from "./lib.mjs";

loadEnv();
const IN_DOCKER = Boolean(process.env.N8N_BIN);
const N8N_PORT = Number(process.env.N8N_LOCAL_PORT ?? 5700);
const N8N_URL = process.env.N8N_URL ?? `http://127.0.0.1:${N8N_PORT}`;
const USER_FOLDER = resolve(process.env.N8N_LOCAL_USER_FOLDER ?? join(ROOT, ".n8n"));
const DATA_DIR = join(ROOT, "data");
const CONVEX_SITE_URL = (process.env.LENDLOOP_CONVEX_SITE_URL ?? process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "").replace(/\/$/, "");
const WEBHOOK_URL = `${N8N_URL}/webhook/${WEBHOOK_PATH}`;

/** Never passed to the n8n process: they only go into n8n's encrypted credential store. */
const SECRET_VARS = ["LENDLOOP_OUTBOUND_SECRET", "LENDLOOP_INBOUND_SECRET", "LENDLOOP_SMTP_HOST", "LENDLOOP_SMTP_PORT", "LENDLOOP_SMTP_SECURE", "LENDLOOP_SMTP_USER", "LENDLOOP_SMTP_PASSWORD"];

/** System variables a Node child process needs on Windows, Linux and macOS. */
const SYSTEM_VARS = ["PATH", "PATHEXT", "SystemRoot", "windir", "ComSpec", "TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "ProgramData", "ProgramFiles", "LANG", "TZ", "NODE_EXTRA_CA_CERTS", "npm_config_cache"];

/**
 * Environment of the n8n child process, built from an allowlist: the signing secrets, Clerk keys
 * and Convex deploy settings from .env.local never reach n8n. Expressions may read $env (the
 * workflows need the Convex URL), so the allowlist is what keeps everything else out.
 */
function n8nEnv(extra = {}) {
  if (IN_DOCKER) {
    const env = { ...process.env, ...extra };
    for (const name of SECRET_VARS) delete env[name];
    return env;
  }
  const env = {};
  for (const name of SYSTEM_VARS) if (process.env[name] !== undefined) env[name] = process.env[name];
  return {
    ...env,
    N8N_USER_FOLDER: USER_FOLDER,
    N8N_PORT: String(N8N_PORT),
    N8N_LISTEN_ADDRESS: "127.0.0.1",
    N8N_HOST: "127.0.0.1",
    N8N_PROTOCOL: "http",
    WEBHOOK_URL: `http://127.0.0.1:${N8N_PORT}/`,
    N8N_EDITOR_BASE_URL: `http://127.0.0.1:${N8N_PORT}/`,
    GENERIC_TIMEZONE: process.env.GENERIC_TIMEZONE ?? "Europe/Berlin",
    N8N_DIAGNOSTICS_ENABLED: "false",
    N8N_PERSONALIZATION_ENABLED: "false",
    N8N_VERSION_NOTIFICATIONS_ENABLED: "false",
    N8N_TEMPLATES_ENABLED: "false",
    N8N_SECURE_COOKIE: "false",
    // The workflows read only LENDLOOP_CONVEX_SITE_URL from $env; nothing secret is in this env.
    N8N_BLOCK_ENV_ACCESS_IN_NODE: "false",
    LENDLOOP_CONVEX_SITE_URL: CONVEX_SITE_URL,
    // Read/Write File nodes may only touch data/ (mock notifications, rendered mails, error log).
    N8N_RESTRICT_FILE_ACCESS_TO: DATA_DIR,
    // E-mails: links into the app, images and font for the files in data/mail-outbox/ (relative,
    // so they open from disk). LENDLOOP_MAIL_MODE=smtp sends real mail through an n8n SMTP
    // credential (docs/N8N.md); default is the mock.
    LENDLOOP_APP_URL: process.env.LENDLOOP_APP_URL ?? "http://127.0.0.1:3240",
    LENDLOOP_EMAIL_ASSET_URL: process.env.LENDLOOP_EMAIL_ASSET_URL ?? "../../emails/img",
    LENDLOOP_EMAIL_FONT_URL: process.env.LENDLOOP_EMAIL_FONT_URL ?? "../../src/fonts/allo/AlloVariableFriendly-Latin.woff2",
    // "smtp" only works after a setup with LENDLOOP_SMTP_HOST (otherwise there is no SMTP node).
    LENDLOOP_MAIL_MODE: process.env.LENDLOOP_MAIL_MODE ?? "mock",
    LENDLOOP_MAIL_FROM: process.env.LENDLOOP_MAIL_FROM ?? "LendLoop <notifications@lendloop.example>",
    // Execution data contains first names and e-mail addresses: pruned after 3 days.
    EXECUTIONS_DATA_PRUNE: "true",
    EXECUTIONS_DATA_MAX_AGE: "72",
    ...extra,
  };
}

/** Runs the n8n CLI (npx with a pinned version locally, the image's binary in Docker). */
function n8nCommand(args) {
  if (IN_DOCKER) return { command: process.env.N8N_BIN, args, shell: false };
  const npx = npxCommand();
  return { command: npx.command, args: [...npx.prefix, "-y", `n8n@${N8N_VERSION}`, ...args], shell: npx.shell };
}

/**
 * The workflows write to `data/...` relative to n8n's working directory. Locally that is the repo;
 * with N8N_BIN (Docker, a server) it is where the n8n service runs, so the caller's directory.
 */
function n8n(args, opts = {}) {
  const { command, args: full, shell } = n8nCommand(args);
  return exec(command, full, { env: n8nEnv(opts.env), quiet: opts.quiet, shell, cwd: IN_DOCKER ? process.cwd() : ROOT });
}

async function mustN8n(args, what) {
  const { code } = await n8n(args);
  if (code !== 0) throw new Error(`${what} failed (n8n ${args[0]} exited with ${code})`);
}

async function n8nIsUp() {
  try {
    return (await fetch(`${N8N_URL}/healthz`)).ok;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------------------------ setup

const SMTP_CREDENTIAL_ID = "lendloopSmtp0001";

/** The workflow without its "Send e-mail (SMTP)" node (mock-only setup). */
function withoutSmtp(workflow) {
  const smtpNodes = new Set(workflow.nodes.filter((n) => n.type === "n8n-nodes-base.emailSend").map((n) => n.name));
  const connections = {};
  for (const [from, value] of Object.entries(workflow.connections)) {
    if (smtpNodes.has(from)) continue;
    connections[from] = { ...value, main: value.main.map((branch) => branch.filter((c) => !smtpNodes.has(c.node))) };
  }
  return { ...workflow, nodes: workflow.nodes.filter((n) => !smtpNodes.has(n.name)), connections };
}

async function setup() {
  if (existsSync(join(ROOT, "emails", "render.mjs"))) {
    const { TARGETS, buildWorkflow } = await import("./build-templates.mjs");
    const stale = TARGETS.filter((t) => !buildWorkflow(t).current).map((t) => t.file);
    if (stale.length) throw new Error(`${stale.join(", ")} out of date with emails/. Run: node n8n/build-templates.mjs`);
  }
  if (!IN_DOCKER && (await n8nIsUp())) {
    throw new Error(`n8n is running on ${N8N_URL}. Stop it first: setup imports into its database and activation happens on start.`);
  }
  const tmpDir = IN_DOCKER ? tmpdir() : DATA_DIR;
  mkdirSync(tmpDir, { recursive: true });
  const tmp = join(tmpDir, `n8n-credentials-${process.pid}-${Date.now()}.tmp.json`);
  const credentials = [
    { id: "lendloopOutHmac1", name: "LendLoop: Convex -> n8n signing secret", type: "crypto", data: { hmacSecret: need("LENDLOOP_OUTBOUND_SECRET") } },
    { id: "lendloopInHmac01", name: "LendLoop: n8n -> Convex signing secret", type: "crypto", data: { hmacSecret: need("LENDLOOP_INBOUND_SECRET") } },
  ];
  // Optional real e-mail. Without an SMTP host there is no credential, and n8n refuses to publish
  // a workflow whose node lacks one, so the SMTP nodes are dropped from the imported copy below.
  const smtp = Boolean(process.env.LENDLOOP_SMTP_HOST);
  if (smtp) {
    credentials.push({
      id: SMTP_CREDENTIAL_ID,
      name: "LendLoop: SMTP",
      type: "smtp",
      data: {
        host: process.env.LENDLOOP_SMTP_HOST,
        port: Number(process.env.LENDLOOP_SMTP_PORT ?? 587),
        secure: process.env.LENDLOOP_SMTP_SECURE === "true",
        user: process.env.LENDLOOP_SMTP_USER ?? "",
        password: process.env.LENDLOOP_SMTP_PASSWORD ?? "",
      },
    });
  }
  try {
    writeFileSync(tmp, JSON.stringify(credentials), { mode: 0o600 });
    await mustN8n(["import:credentials", `--input=${tmp}`], "Importing credentials");
  } finally {
    rmSync(tmp, { force: true });
  }
  if (existsSync(tmp)) throw new Error(`Could not delete ${tmp}; delete it by hand.`);

  // The error handler first, so the other two can reference it by ID.
  for (const key of ["errors", "notify", "overdue"]) {
    const file = join(WORKFLOW_DIR, WORKFLOWS[key].file);
    const workflow = JSON.parse(readFileSync(file, "utf8"));
    if (smtp || !workflow.nodes.some((n) => n.type === "n8n-nodes-base.emailSend")) {
      await mustN8n(["import:workflow", `--input=${file}`], `Importing ${WORKFLOWS[key].file}`);
      continue;
    }
    const copy = join(tmpDir, `n8n-mock-${process.pid}-${WORKFLOWS[key].file}`);
    try {
      writeFileSync(copy, JSON.stringify(withoutSmtp(workflow)));
      await mustN8n(["import:workflow", `--input=${copy}`], `Importing ${WORKFLOWS[key].file} (mock e-mail only)`);
    } finally {
      rmSync(copy, { force: true });
    }
  }
  for (const wf of Object.values(WORKFLOWS)) {
    if (wf.publish) await mustN8n(["publish:workflow", `--id=${wf.id}`], `Publishing ${wf.id}`);
  }
  console.log(`\nCredentials and workflows imported, ${Object.values(WORKFLOWS).filter((w) => w.publish).length} workflows published.`);
  if (!IN_DOCKER) console.log("Start n8n with: node n8n/n8n.mjs start   (then: node n8n/n8n.mjs convex-env)");
}

// ------------------------------------------------------------------------------------ helpers for Convex

function convex(args, { quiet = true } = {}) {
  return exec(process.execPath, [join(ROOT, "scripts", "convex.mjs"), ...args], { quiet, shell: false });
}

async function convexRun(fn, args, identity) {
  const cli = ["run", fn, JSON.stringify(args)];
  if (identity) cli.push("--identity", JSON.stringify(identity));
  const { code, stdout, stderr } = await convex(cli);
  if (code !== 0) throw new Error(`convex run ${fn} failed: ${(stderr || stdout).trim().split("\n").slice(-3).join(" ")}`);
  const text = stdout.trim();
  return text ? JSON.parse(text) : null;
}

async function convexData(table, limit = 1000) {
  const { code, stdout, stderr } = await convex(["data", table, "--limit", String(limit), "--format", "jsonLines"]);
  if (code !== 0) throw new Error(`convex data ${table} failed: ${stderr.trim()}`);
  return stdout.split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
}

async function convexEnv() {
  const { code, stderr } = await convex(["env", "set", "N8N_REQUEST_WEBHOOK_URL", WEBHOOK_URL]);
  if (code !== 0) throw new Error(`convex env set failed: ${stderr.trim()}`);
  const list = await convex(["env", "list"]);
  const missing = ["LENDLOOP_OUTBOUND_SECRET", "LENDLOOP_INBOUND_SECRET"].filter((n) => !new RegExp(`^${n}\\b`, "m").test(list.stdout));
  console.log(`Convex N8N_REQUEST_WEBHOOK_URL = ${WEBHOOK_URL}`);
  if (missing.length) throw new Error(`Also set on Convex: ${missing.join(", ")} (npm run convex -- env set NAME value)`);
}

// ------------------------------------------------------------------------------------ run-overdue

/** Executes the overdue workflow once through the n8n CLI (separate process, own task broker port). */
async function runOverdue({ quiet = false } = {}) {
  const { code, stdout } = await n8n(["execute", `--id=${WORKFLOWS.overdue.id}`, "--rawOutput"], {
    quiet: true,
    env: { N8N_RUNNERS_BROKER_PORT: String(N8N_PORT + 2), N8N_PORT: String(N8N_PORT + 3) },
  });
  if (code !== 0) throw new Error(`Overdue workflow run failed:\n${stdout.slice(-2000)}`);
  const start = stdout.indexOf("{");
  const run = start >= 0 ? JSON.parse(stdout.slice(start)) : null;
  const nodes = run?.data?.resultData?.runData ?? {};
  const items = (name) => nodes[name]?.[0]?.data?.main?.[0]?.length ?? 0;
  const summary = {
    overdue: items("Only loans"),
    afterDedupe: items("Once per loan and day"),
    reported: items("Report reminder to Convex"),
    status: run?.status ?? (run?.data?.resultData?.error ? "error" : "success"),
  };
  if (!quiet) console.log(`Overdue run: ${summary.overdue} overdue, ${summary.afterDedupe} new today, ${summary.reported} reported to Convex (${summary.status})`);
  return summary;
}

// ------------------------------------------------------------------------------------ export

const VOLATILE = ["versionId", "activeVersionId", "meta", "createdAt", "updatedAt", "triggerCount", "shared", "isArchived", "activeVersion", "versionCounter", "parentFolder", "homeProject", "description", "staticData"];

async function exportWorkflows() {
  mkdirSync(DATA_DIR, { recursive: true });
  for (const wf of Object.values(WORKFLOWS)) {
    const out = join(DATA_DIR, `export-${wf.id}.json`);
    await mustN8n(["export:workflow", `--id=${wf.id}`, `--output=${out}`], `Exporting ${wf.id}`);
    let data = JSON.parse(readFileSync(out, "utf8"));
    rmSync(out, { force: true });
    if (Array.isArray(data)) data = data[0];
    for (const key of VOLATILE) delete data[key];
    data.active = false; // setup publishes explicitly
    data.pinData = {};
    writeFileSync(join(WORKFLOW_DIR, wf.file), JSON.stringify(data, null, 2) + "\n");
    console.log(`wrote n8n/workflows/${wf.file}`);
  }
}

// ------------------------------------------------------------------------------------ demo

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const readLog = (file) => (existsSync(join(DATA_DIR, file)) ? readFileSync(join(DATA_DIR, file), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const ok = (label, pass, detail = "") => {
  console.log(`${pass ? "  PASS" : "  FAIL"}  ${label}${detail ? `: ${detail}` : ""}`);
  if (!pass) process.exitCode = 1;
  return pass;
};

async function demo() {
  const outbound = need("LENDLOOP_OUTBOUND_SECRET");
  const inbound = need("LENDLOOP_INBOUND_SECRET");
  if (!CONVEX_SITE_URL) throw new Error("NEXT_PUBLIC_CONVEX_SITE_URL is missing in .env.local (run npm run convex once)");
  if (!(await n8nIsUp())) throw new Error(`n8n is not running on ${N8N_URL} (node n8n/n8n.mjs start)`);
  await convexEnv();

  // 1. A seeded neighbour asks to borrow a tool, the owner approves: two loan events.
  console.log("\n1. Request notification (Convex outbox -> signed webhook -> n8n -> signed write-back)");
  const users = await convexData("users");
  const seeded = users.filter((u) => u.tokenIdentifier.startsWith("seed|"));
  const byId = new Map(users.map((u) => [u._id, u]));
  const tools = (await convexData("tools")).filter((t) => t.removedAt === undefined && byId.get(t.ownerId)?.tokenIdentifier.startsWith("seed|"));
  const identity = (user) => ({ issuer: "seed", subject: user.tokenIdentifier.slice("seed|".length) });
  let loanId = null;
  let tool;
  let borrower;
  let owner;
  for (let attempt = 0; attempt < 8 && !loanId; attempt++) {
    tool = tools[Math.floor(Math.random() * tools.length)];
    owner = byId.get(tool.ownerId);
    const others = seeded.filter((u) => u._id !== owner._id);
    borrower = others[Math.floor(Math.random() * others.length)];
    const start = addDays(today(), 10 + Math.floor(Math.random() * 300));
    try {
      loanId = await convexRun("loans:request", { toolId: tool._id, startDate: start, endDate: addDays(start, 1) }, identity(borrower));
    } catch (error) {
      if (!/CONFLICT|RATE_LIMITED/.test(String(error))) throw error;
    }
  }
  if (!loanId) throw new Error("Could not create a loan request (conflicts or rate limit); run the demo again.");
  console.log(`  ${borrower.firstName} requests "${tool.name}" from ${owner.firstName}: loan ${loanId}`);
  const HANDOVER_NOTE = "Library on Main St, by the bike racks";
  await convexRun("loans:approve", { loanId, handover: { note: HANDOVER_NOTE, time: "Sat 10 to 12" } }, identity(owner));
  console.log(`  ${owner.firstName} approves it with a pickup note (stays in Convex)`);

  const outboxRows = await waitFor(
    async () => {
      const rows = (await convexData("outbox", 200)).filter((r) => r.loanId === loanId);
      return rows.length >= 2 && rows.every((r) => r.status !== "pending") ? rows : null;
    },
    { what: "Convex to deliver both events", timeoutMs: 60_000 },
  );
  ok("Convex delivered both events to n8n (2xx)", outboxRows.every((r) => r.status === "delivered"), outboxRows.map((r) => `${r.type}=${r.status}`).join(", "));
  const notifyKeys = outboxRows.map((r) => `notify:${r.eventId}`);
  const events = await waitFor(
    async () => {
      const rows = (await convexData("automationEvents")).filter((e) => notifyKeys.includes(e.idempotencyKey));
      return rows.length === 2 && rows.every((e) => e.status === "sent") ? rows : null;
    },
    { what: "n8n to write notification-status back", timeoutMs: 60_000 },
  ).catch(() => []);
  ok("n8n wrote status 'sent' back, exactly one record per event", events.length === 2, events.map((e) => `${e.idempotencyKey.slice(0, 15)}...=${e.status}`).join(", "));
  const logged = readLog("notifications.log").filter((l) => outboxRows.some((r) => r.eventId === l.eventId));
  ok("Mock notifications in data/notifications.log", logged.length === 2, logged.map((l) => `${l.type} -> ${l.to}`).join(", "));
  const mailOf = (r) => join(DATA_DIR, "mail-outbox", `${r.eventId}.html`);
  const html = outboxRows.filter((r) => existsSync(mailOf(r))).map((r) => readFileSync(mailOf(r), "utf8"));
  // The owner's mail names the borrower, the borrower's mail names the owner.
  const named = outboxRows.every((r) => {
    const h = existsSync(mailOf(r)) ? readFileSync(mailOf(r), "utf8") : "";
    return h.includes(tool.name) && h.includes(r.type === "loan.requested" ? borrower.firstName : owner.firstName);
  });
  ok(
    "Rendered e-mails in data/mail-outbox/, one per event, naming the other person",
    html.length === 2 && named,
    outboxRows.map((r) => `${r.type} -> mail-outbox/${r.eventId.slice(0, 8)}....html`).join(", "),
  );
  ok("The approval mail points to the app for the pickup details", html.some((h) => h.includes("shared the pickup details in the app")));
  ok("No mail contains the handover note or time", html.every((h) => !h.includes("Main St") && !h.includes("Sat 10 to 12")));

  const replay = await signedPost(`${CONVEX_SITE_URL}/n8n/notification-status`, { eventId: outboxRows[0].eventId, loanId, status: "sent" }, inbound);
  const after = (await convexData("automationEvents")).filter((e) => notifyKeys.includes(e.idempotencyKey));
  ok("Replayed write-back (an n8n retry) is a no-op", replay.status === 200 && replay.json?.duplicate === true && after.length === 2, `HTTP ${replay.status} ${replay.text}`);

  // 2. Overdue reminders, run twice on the same day.
  console.log("\n2. Overdue reminders (signed GET -> per loan reminder -> signed write-back), run twice");
  const ts = nowSeconds();
  const overdue = await (await fetch(`${CONVEX_SITE_URL}/n8n/overdue-loans`, { headers: { [TIMESTAMP_HEADER]: ts, [SIGNATURE_HEADER]: signGet(inbound, ts, "/n8n/overdue-loans") } })).json();
  console.log(`  Convex reports ${overdue.length} overdue loan(s)`);
  const reminderKeys = overdue.map((l) => `reminder:${l.loanId}:${today()}`);
  const logBefore = readLog("notifications.log").filter((l) => l.kind === "overdue_reminder" && l.reminderDate === today()).length;
  const run1 = await runOverdue();
  const run2 = await runOverdue();
  const reminders = (await convexData("automationEvents")).filter((e) => reminderKeys.includes(e.idempotencyKey));
  const perLoan = reminderKeys.map((k) => reminders.filter((e) => e.idempotencyKey === k).length);
  ok("Both runs succeeded", run1.status === "success" && run2.status === "success", `${run1.status}, ${run2.status}`);
  ok("Exactly one reminder record per overdue loan for today", perLoan.every((n) => n === 1), `records per loan: [${perLoan.join(", ")}]`);
  ok("Second run sent no reminder again", run2.afterDedupe === 0 && run2.reported === 0, `run 1 new: ${run1.afterDedupe}, run 2 new: ${run2.afterDedupe}`);
  const logAfter = readLog("notifications.log").filter((l) => l.kind === "overdue_reminder" && l.reminderDate === today()).length;
  console.log(`  data/notifications.log: ${logAfter - logBefore} new reminder line(s) from both runs`);
  if (run1.afterDedupe === 0 && overdue.length > 0) console.log("  (today's reminders had already been sent by an earlier run, so run 1 had nothing new either)");
  if (overdue[0]) {
    const again = await signedPost(`${CONVEX_SITE_URL}/n8n/reminder-status`, { loanId: overdue[0].loanId, reminderDate: today(), status: "sent" }, inbound);
    const count = (await convexData("automationEvents")).filter((e) => e.idempotencyKey === reminderKeys[0]).length;
    ok("Replayed reminder write-back is a no-op", again.json?.duplicate === true && count === 1, `HTTP ${again.status} ${again.text}`);
  }

  // 3. Tampered signatures in both directions.
  console.log("\n3. Tampered signatures");
  const fakeEvent = { eventId: crypto.randomUUID(), type: "loan.approved", loanId, recipient: { firstName: "Mallory", email: "mallory@lendloop.example" }, counterpart: { firstName: "Trent" }, tool: { name: tool.name }, dates: { start: today(), end: today() } };
  const errLinesBefore = readLog("n8n-errors.log").length;
  const tamperedHook = await signedPost(WEBHOOK_URL, fakeEvent, outbound, { tamper: (s) => s.replace("Mallory", "Mallorz"), headers: { [EVENT_ID_HEADER]: fakeEvent.eventId } });
  const wrongSecret = await signedPost(WEBHOOK_URL, fakeEvent, "not-the-secret");
  const staleHook = await signedPost(WEBHOOK_URL, fakeEvent, outbound, { timestamp: String(Math.floor(Date.now() / 1000) - 600) });
  ok("n8n rejects tampered body, wrong secret and stale timestamp with 401", [tamperedHook, wrongSecret, staleHook].every((r) => r.status === 401), [tamperedHook, wrongSecret, staleHook].map((r) => r.status).join(", "));
  await sleep(1500);
  const rejLines = readLog("n8n-errors.log").slice(errLinesBefore).filter((l) => l.kind === "signature_rejected");
  ok("n8n logged each rejection (reason only) in data/n8n-errors.log", rejLines.length >= 3, rejLines.map((l) => l.reason).join(", "));
  const notLogged = readLog("notifications.log").some((l) => l.eventId === fakeEvent.eventId);
  ok("No notification was sent for the rejected calls", !notLogged);

  const auditBefore = (await convexData("auditLog")).filter((a) => a.action === "signature.rejected").length;
  const tamperedConvex = await signedPost(`${CONVEX_SITE_URL}/n8n/reminder-status`, { loanId, reminderDate: today(), status: "sent" }, inbound, { tamper: (s) => s.replace("sent", "failed") });
  const audit = (await convexData("auditLog")).filter((a) => a.action === "signature.rejected");
  ok("Convex rejects a tampered n8n write-back with 401 and audits it", tamperedConvex.status === 401 && audit.length === auditBefore + 1, `HTTP ${tamperedConvex.status}, audit: ${audit[0]?.targetId} ${audit[0]?.detail}`);

  // 4. A failing run lands in Convex through the error workflow.
  console.log("\n4. Error workflow (correctly signed event whose write-back Convex refuses with 404)");
  const errorsBefore = (await convexData("automationEvents")).filter((e) => e.kind === "workflow_error").map((e) => e._id);
  const orphan = { ...fakeEvent, eventId: crypto.randomUUID(), recipient: { firstName: "Robin", email: "robin@lendloop.example" } };
  const accepted = await signedPost(WEBHOOK_URL, orphan, outbound);
  ok("n8n accepts the signed event", accepted.status === 200, `HTTP ${accepted.status}`);
  const wfErrors = await waitFor(
    async () => {
      const rows = (await convexData("automationEvents")).filter((e) => e.kind === "workflow_error" && !errorsBefore.includes(e._id));
      return rows.length ? rows : null;
    },
    { what: "the error workflow to report to Convex", timeoutMs: 90_000, intervalMs: 2000 },
  ).catch(() => []);
  ok("Write-back failed after 3 tries, error workflow reported it to Convex", wfErrors.length >= 1, wfErrors[0]?.detail);
  const errLine = readLog("n8n-errors.log").filter((l) => l.kind === "workflow_error").at(-1);
  ok("...and logged it in data/n8n-errors.log", Boolean(errLine), errLine ? `${errLine.workflow} / ${errLine.node}` : "");

  console.log(process.exitCode ? "\nDemo finished with failures." : "\nDemo finished: all checks passed.");
}

// ------------------------------------------------------------------------------------ main

const command = process.argv[2];
const commands = {
  start: async () => {
    mkdirSync(join(DATA_DIR, "mail-outbox"), { recursive: true });
    if (!CONVEX_SITE_URL) console.warn("Warning: NEXT_PUBLIC_CONVEX_SITE_URL is not set, the workflows cannot reach Convex.");
    console.log(`n8n ${N8N_VERSION} on ${N8N_URL} (data: ${USER_FOLDER}), Convex: ${CONVEX_SITE_URL}`);
    const { command, args, shell } = n8nCommand(["start"]);
    const { spawn } = await import("node:child_process");
    const child = spawn(command, args, { env: n8nEnv(), cwd: ROOT, stdio: "inherit", shell });
    console.log(`n8n launcher PID ${child.pid}`);
    for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
    await new Promise((done) => child.on("exit", (code) => done((process.exitCode = code ?? 1))));
  },
  setup,
  "convex-env": convexEnv,
  "run-overdue": () => runOverdue(),
  demo,
  export: exportWorkflows,
  // Any other n8n CLI command with the same environment, e.g. `cli list:workflow --active=true`.
  cli: async () => {
    const { code } = await n8n(process.argv.slice(3), { env: { N8N_RUNNERS_BROKER_PORT: String(N8N_PORT + 2), N8N_PORT: String(N8N_PORT + 3) } });
    process.exitCode = code;
  },
};
if (!commands[command]) {
  console.log(`Usage: node n8n/n8n.mjs ${Object.keys(commands).join(" | ")}`);
  process.exitCode = 1;
} else {
  try {
    await commands[command]();
  } catch (error) {
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  }
}
