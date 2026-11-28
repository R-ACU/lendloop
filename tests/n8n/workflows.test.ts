// @vitest-environment node
/**
 * Static checks on the exported n8n workflows (n8n/workflows/*.json): no secrets, no local
 * paths or hard-coded hosts, signing through n8n credentials, retries and the error workflow.
 */
import { createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";

const dir = join(__dirname, "..", "..", "n8n", "workflows");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
type Node = {
  name: string;
  type: string;
  parameters: Record<string, unknown>;
  credentials?: Record<string, { id: string; name: string }>;
  retryOnFail?: boolean;
  maxTries?: number;
};
type Workflow = { id: string; name: string; nodes: Node[]; settings: Record<string, unknown>; connections: Record<string, unknown> };
const workflows = Object.fromEntries(files.map((f) => [f, JSON.parse(readFileSync(join(dir, f), "utf8")) as Workflow]));
const raw = Object.fromEntries(files.map((f) => [f, readFileSync(join(dir, f), "utf8")]));

const CREDENTIALS = { lendloopOutHmac1: "outbound", lendloopInHmac01: "inbound" } as const;
const byName = (wf: Workflow, name: string) => wf.nodes.find((n) => n.name === name)!;

test("all three workflows are exported", () => {
  expect(files.sort()).toEqual(["error-handler.json", "overdue-reminders.json", "request-notification.json"]);
});

describe.each(files)("%s", (file) => {
  const wf = workflows[file];
  const text = raw[file];

  test("contains no secret-looking values", () => {
    const hits = [
      ...text.matchAll(/\b[0-9a-f]{32,}\b/gi), // hex keys and HMACs
      ...text.matchAll(/[A-Za-z0-9+/]{40,}={0,2}/g), // base64 blobs
      ...text.matchAll(/\b(sk|pk)_(live|test)_[A-Za-z0-9]{8,}/g),
      ...text.matchAll(/"(hmacSecret|password|apiKey|token|secret)"\s*:/gi),
      ...text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\./g),
    ].map((m) => m[0].slice(0, 16));
    expect(hits).toEqual([]);
  });

  test("contains no local paths, hosts or ports", () => {
    expect(text).not.toMatch(/localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal|:(3250|3251|5700|5678)\b/);
    expect(text).not.toMatch(/[A-Za-z]:\\\\|[A-Za-z]:\/|\/home\/|\/Users\/|\\\\Users\\\\/);
    expect(text).not.toMatch(/https?:\/\//);
  });

  test("is inactive in the file (setup publishes explicitly) and has no pinned data", () => {
    expect((wf as unknown as { active: boolean }).active).toBe(false);
    expect((wf as unknown as { pinData?: object }).pinData ?? {}).toEqual({});
  });

  test("HTTP requests go to $env.LENDLOOP_CONVEX_SITE_URL, signed, with retries", () => {
    for (const node of wf.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest")) {
      expect(node.parameters.url, node.name).toMatch(/^=\{\{ \$env\.LENDLOOP_CONVEX_SITE_URL \}\}/);
      const headers = (node.parameters.headerParameters as { parameters: { name: string; value: string }[] }).parameters;
      expect(headers.map((h) => h.name), node.name).toEqual(["X-LendLoop-Timestamp", "X-LendLoop-Signature"]);
      expect(headers[1].value).toBe("=v1={{ $json.signature }}");
      expect(node.retryOnFail, node.name).toBe(true);
      expect(node.maxTries, node.name).toBe(3);
    }
  });

  test("every HMAC uses a LendLoop crypto credential reference", () => {
    const crypto = wf.nodes.filter((n) => n.type === "n8n-nodes-base.crypto");
    expect(crypto.length).toBeGreaterThan(0);
    for (const node of crypto) {
      expect(node.parameters.action).toBe("hmac");
      expect(node.parameters.type).toBe("SHA256");
      const ref = node.credentials?.crypto;
      expect(ref && Object.keys(CREDENTIALS)).toContain(ref?.id);
    }
  });
});

test("Convex -> n8n is verified with the outbound secret, every write to Convex signed with the inbound one", () => {
  const notify = workflows["request-notification.json"];
  expect(byName(notify, "Sign raw body").credentials?.crypto.id).toBe("lendloopOutHmac1");
  for (const wf of Object.values(workflows)) {
    for (const node of wf.nodes.filter((n) => n.type === "n8n-nodes-base.crypto" && n.name !== "Sign raw body")) {
      expect(node.credentials?.crypto.id, `${wf.name}: ${node.name}`).toBe("lendloopInHmac01");
    }
  }
});

test("both workflows use the error handler as error workflow", () => {
  const errorId = workflows["error-handler.json"].id;
  expect(workflows["error-handler.json"].nodes[0].type).toBe("n8n-nodes-base.errorTrigger");
  expect(workflows["request-notification.json"].settings.errorWorkflow).toBe(errorId);
  expect(workflows["overdue-reminders.json"].settings.errorWorkflow).toBe(errorId);
});

test("the webhook reads the raw body and answers through response nodes", () => {
  const hook = byName(workflows["request-notification.json"], "Convex webhook");
  expect(hook.parameters).toMatchObject({ httpMethod: "POST", responseMode: "responseNode", options: { rawBody: true } });
  expect(byName(workflows["request-notification.json"], "Sign raw body").parameters.value).toBe("={{ $json.ts }}.{{ $json.rawBody }}");
});

test("overdue reminders run daily at 08:00 and have a manual trigger", () => {
  const wf = workflows["overdue-reminders.json"];
  expect(byName(wf, "Every day 08:00").parameters).toEqual({ rule: { interval: [{ triggerAtHour: 8 }] } });
  expect(wf.nodes.some((n) => n.type === "n8n-nodes-base.manualTrigger")).toBe(true);
  expect(byName(wf, "Sign request").parameters.value).toBe("={{ $json.ts }}.GET {{ $json.path }}");
});

// ---------------------------------------------------------------- the Code node that verifies signatures

const verifyCode = byName(workflows["request-notification.json"], "Verify signature").parameters.jsCode as string;
const SECRET = "verify-node-test"; // test-only key
const event = {
  eventId: "0b7f1c52-6f0e-4c8e-9a51-2a9d3c4b5e61",
  type: "loan.approved",
  loanId: "loan123",
  recipient: { firstName: "Maya", email: "maya@lendloop.example" },
  counterpart: { firstName: "Sam" },
  tool: { name: "Cordless drill" },
  dates: { start: "2026-11-28", end: "2026-11-30" },
  extra: "dropped",
};

/** Runs the node's code like n8n would: the Crypto node's output as input item. */
function verify(rawBody: string, { ts = String(Math.floor(Date.now() / 1000)), header }: { ts?: string; header?: string } = {}) {
  const expected = createHmac("sha256", SECRET).update(`${ts}.${rawBody}`).digest("hex");
  const item = { json: { ts, header: header ?? `v1=${expected}`, rawBody, signature: expected } };
  const result = runInNewContext(`(function () {\n${verifyCode}\n})()`, { $input: { first: () => item } });
  return result[0].json;
}

describe("Verify signature node", () => {
  const body = JSON.stringify(event);

  test("accepts a valid signature and keeps only the needed fields", () => {
    const out = verify(body);
    expect(out.ok).toBe(true);
    expect(out.event).toEqual({
      eventId: event.eventId,
      type: event.type,
      loanId: event.loanId,
      recipient: event.recipient,
      counterpart: event.counterpart,
      tool: event.tool,
      dates: event.dates,
    });
  });

  test("rejects a wrong signature, a stale or future timestamp and missing headers", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const wrong = `v1=${createHmac("sha256", "other").update(`${ts}.${body}`).digest("hex")}`;
    expect(verify(body, { header: wrong })).toMatchObject({ ok: false, status: 401, reason: "bad_signature" });
    expect(verify(body, { header: "v1=abc" })).toMatchObject({ ok: false, reason: "bad_signature" });
    expect(verify(body, { ts: String(Number(ts) - 301) })).toMatchObject({ ok: false, reason: "stale_timestamp" });
    expect(verify(body, { ts: String(Number(ts) + 301) })).toMatchObject({ ok: false, reason: "stale_timestamp" });
    expect(verify(body, { ts: "" })).toMatchObject({ ok: false, reason: "missing_headers" });
    expect(verify(body, { header: "" })).toMatchObject({ ok: false, reason: "missing_headers" });
    expect(verify(body, { ts: "12a" })).toMatchObject({ ok: false, reason: "bad_timestamp" });
  });

  test("passes on only the name of a public handover spot; anything else in it is dropped", () => {
    const withSpot = verify(JSON.stringify({ ...event, handover: { spot: "Library steps", note: "Blue gate, 14 Palm St" } }));
    expect(withSpot.ok).toBe(true);
    expect(withSpot.event.handover).toEqual({ spot: "Library steps" });
    expect(JSON.stringify(withSpot)).not.toContain("Blue gate");
    expect(verify(JSON.stringify({ ...event, handover: { spot: "" } }))).toMatchObject({ status: 400, reason: "invalid_payload" });
  });

  test("passes on only the other person's first name", () => {
    const out = verify(JSON.stringify({ ...event, counterpart: { firstName: "Sam", email: "sam@lendloop.example", avatar: "x.png" } }));
    expect(out.event.counterpart).toEqual({ firstName: "Sam" });
    expect(JSON.stringify(out)).not.toContain("sam@");
  });

  test("a rejection carries no payload data", () => {
    const out = verify(body, { header: "v1=" + "0".repeat(64) });
    expect(Object.keys(out).sort()).toEqual(["ok", "reason", "status"]);
  });

  test("a validly signed but malformed payload is a 400", () => {
    expect(verify("not json")).toMatchObject({ ok: false, status: 400, reason: "invalid_json" });
    expect(verify(JSON.stringify({ ...event, type: "loan.exploded" }))).toMatchObject({ status: 400, reason: "invalid_payload" });
    expect(verify(JSON.stringify({ ...event, recipient: { firstName: "Maya" } }))).toMatchObject({ status: 400 });
    expect(verify(JSON.stringify({ ...event, counterpart: undefined }))).toMatchObject({ status: 400, reason: "invalid_payload" });
    expect(verify(JSON.stringify({ ...event, counterpart: { firstName: "" } }))).toMatchObject({ status: 400, reason: "invalid_payload" });
  });

  test("the HMAC covers the exact raw bytes (whitespace and unicode included)", () => {
    const pretty = JSON.stringify({ ...event, tool: { name: "Säge 🪚" } }, null, 2);
    expect(verify(pretty).ok).toBe(true);
    const ts = String(Math.floor(Date.now() / 1000));
    const signedCompact = `v1=${createHmac("sha256", SECRET).update(`${ts}.${JSON.stringify(JSON.parse(pretty))}`).digest("hex")}`;
    expect(verify(pretty, { ts, header: signedCompact }).ok).toBe(false);
  });
});
