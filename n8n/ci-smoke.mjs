#!/usr/bin/env node
/**
 * Smoke test for a running n8n with the LendLoop workflows (CI against docker-compose.yml,
 * or locally against `node n8n/n8n.mjs start`).
 *
 *   docker compose up -d --wait && node n8n/ci-smoke.mjs
 *   N8N_CLI="node n8n/n8n.mjs cli" node n8n/ci-smoke.mjs        # local npx n8n
 *
 * Checks: n8n becomes ready; the three workflows are imported and active (n8n CLI
 * `list:workflow --active=true`); the request-notification webhook is live and rejects
 * unsigned, wrongly signed and stale calls with 401; with LENDLOOP_OUTBOUND_SECRET set, a
 * correctly signed event is accepted with 200.
 *
 * Env: N8N_URL (default http://127.0.0.1:5700), N8N_CLI (default `docker compose exec -T n8n n8n`,
 * "skip" to skip the CLI check), LENDLOOP_OUTBOUND_SECRET (optional, from env or .env).
 */
import { WEBHOOK_PATH, WORKFLOWS, exec, loadEnv, signedPost, waitFor } from "./lib.mjs";

loadEnv();
const N8N_URL = process.env.N8N_URL ?? "http://127.0.0.1:5700";
const CLI = process.env.N8N_CLI ?? "docker compose exec -T n8n n8n";
const WEBHOOK = `${N8N_URL}/webhook/${WEBHOOK_PATH}`;
let failed = 0;
const check = (label, pass, detail = "") => {
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}${detail ? `: ${detail}` : ""}`);
  if (!pass) failed++;
};

await waitFor(async () => (await fetch(`${N8N_URL}/healthz/readiness`)).ok, { timeoutMs: 180_000, intervalMs: 2000, what: `n8n at ${N8N_URL}` });
check("n8n is ready", true, N8N_URL);

if (CLI !== "skip") {
  const [command, ...prefix] = CLI.split(" ");
  const { code, stdout, stderr } = await exec(command, [...prefix, "list:workflow", "--active=true", "--onlyId"], { quiet: true, shell: false });
  const active = `${stdout}\n${stderr}`;
  for (const wf of Object.values(WORKFLOWS)) {
    check(`workflow ${wf.id} (${wf.file}) is active`, code === 0 && active.includes(wf.id));
  }
}

// The webhook is registered only while the workflow is active, so these also prove activation.
const event = {
  eventId: crypto.randomUUID(),
  type: "loan.requested",
  loanId: "ci-smoke-loan",
  recipient: { firstName: "Casey", email: "casey@lendloop.example" },
  counterpart: { firstName: "Robin" },
  tool: { name: "Ladder" },
  dates: { start: "2030-01-01", end: "2030-01-02" },
};
const webhookReady = await waitFor(
  async () => {
    const r = await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) });
    return r.status !== 404 ? r : null;
  },
  { timeoutMs: 60_000, intervalMs: 2000, what: "the webhook to be registered" },
).catch(() => null);
check("unsigned call is rejected with 401", webhookReady?.status === 401, `HTTP ${webhookReady?.status ?? "no webhook"}`);
const wrong = await signedPost(WEBHOOK, event, "wrong-secret");
check("wrong secret is rejected with 401", wrong.status === 401, `HTTP ${wrong.status}`);

const secret = process.env.LENDLOOP_OUTBOUND_SECRET;
if (secret) {
  const stale = await signedPost(WEBHOOK, event, secret, { timestamp: String(Math.floor(Date.now() / 1000) - 600) });
  check("stale timestamp is rejected with 401", stale.status === 401, `HTTP ${stale.status}`);
  const tampered = await signedPost(WEBHOOK, event, secret, { tamper: (s) => s.replace("Ladder", "Laddex") });
  check("tampered body is rejected with 401", tampered.status === 401, `HTTP ${tampered.status}`);
  const good = await signedPost(WEBHOOK, event, secret);
  check("correctly signed event is accepted", good.status === 200 && good.json?.eventId === event.eventId, `HTTP ${good.status}`);
} else {
  console.log("SKIP  signed checks (LENDLOOP_OUTBOUND_SECRET not set)");
}

console.log(failed ? `\n${failed} check(s) failed` : "\nAll smoke checks passed");
process.exitCode = failed ? 1 : 0;
