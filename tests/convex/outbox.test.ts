/** Transactional outbox: one signed webhook per status change, retries with backoff, dead after 5. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { bodySigningInput, verifySignature } from "../../convex/lib/hmac";
import { DELIVERY_TIMEOUT_MS, MAX_ATTEMPTS, RETRY_DELAYS_MS } from "../../convex/outbox";
import { member, pendingLoan, setup, type T } from "./helpers";

const SECRET = "test-outbound-secret";
const URL = "https://n8n.test/webhook/lendloop-request";

beforeEach(() => {
  vi.stubEnv("LENDLOOP_OUTBOUND_SECRET", SECRET);
  vi.stubEnv("N8N_REQUEST_WEBHOOK_URL", URL);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const outbox = (t: T) => t.run(async (ctx) => await ctx.db.query("outbox").collect());
const events = (t: T, kind?: Doc<"automationEvents">["kind"]) =>
  t.run(async (ctx) => (await ctx.db.query("automationEvents").collect()).filter((e) => !kind || e.kind === kind));

/**
 * Runs every delivery that is due after `ms` more milliseconds (plus a few ms:
 * convex-test schedules `runAfter(0)` one millisecond after the mutation).
 */
async function runDue(t: T, ms = 0) {
  vi.advanceTimersByTime(ms + 5);
  await t.finishInProgressScheduledFunctions();
}

function mockFetch(respond: () => Promise<Response> | Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return await respond();
    }),
  );
  return calls;
}

describe("recipient without an e-mail address", () => {
  test("is recorded as failed once instead of being retried against n8n", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t);
    await t.run(async (ctx) => ctx.db.patch(borrower.id, { email: undefined }));
    const calls = mockFetch(() => new Response("ok"));
    await owner.as.mutation(api.loans.approve, { loanId });
    await runDue(t);
    const rows = await outbox(t);
    expect(rows.map((r) => r.type)).toEqual(["loan.requested"]);
    expect(calls.every((c) => !String(c.init.body).includes("loan.approved"))).toBe(true);
    const failed = (await events(t, "request_notification")).filter((e) => e.status === "failed");
    expect(failed).toHaveLength(1);
    expect(failed[0].detail).toBe("loan.approved: no contact address");
  });
});

describe("enqueue on every status change", () => {
  test("request, approve, return each enqueue one event for the right person", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId });
    await owner.as.mutation(api.loans.markReturned, { loanId });
    const rows = await outbox(t);
    expect(rows.map((r) => [r.type, r.payload.recipient.firstName])).toEqual([
      ["loan.requested", "Maya"],
      ["loan.approved", "Tom"],
      ["loan.returned", "Tom"],
    ]);
    expect(rows.every((r) => r.status === "pending" && r.loanId === loanId)).toBe(true);
    expect(await events(t, "request_notification")).toHaveLength(3);
  });

  test("decline notifies the borrower, cancel notifies the owner", async () => {
    const t = setup();
    const first = await pendingLoan(t);
    await first.owner.as.mutation(api.loans.decline, { loanId: first.loanId });
    const lea = await member(t, "Lea");
    const second = await lea.as.mutation(api.loans.request, { toolId: first.toolId, startDate: "2026-12-01", endDate: "2026-12-02" });
    await lea.as.mutation(api.loans.cancel, { loanId: second });
    const rows = (await outbox(t)).map((r) => [r.type, r.payload.recipient.firstName]);
    expect(rows).toContainEqual(["loan.declined", "Tom"]);
    expect(rows).toContainEqual(["loan.cancelled", "Maya"]);
  });

  test("removing a listing notifies every borrower with an open request", async () => {
    const t = setup();
    const { toolId } = await pendingLoan(t);
    const admin = await member(t, "Ada", { admin: true });
    await admin.as.mutation(api.tools.adminRemove, { toolId });
    expect((await outbox(t)).map((r) => r.type)).toEqual(["loan.requested", "loan.cancelled"]);
  });

  test("the payload carries only what the message needs", async () => {
    const t = setup();
    await pendingLoan(t);
    const [row] = await outbox(t);
    expect(Object.keys(row.payload).sort()).toEqual(["counterpart", "dates", "eventId", "loanId", "recipient", "tool", "type"]);
    expect(Object.keys(row.payload.recipient).sort()).toEqual(["email", "firstName"]);
    expect(Object.keys(row.payload.counterpart!)).toEqual(["firstName"]);
    expect(Object.keys(row.payload.tool)).toEqual(["name"]);
  });

  test("every event names the other person on the loan, by first name only", async () => {
    const t = setup();
    const { owner, loanId, toolId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId });
    await owner.as.mutation(api.loans.markReturned, { loanId });
    const lea = await member(t, "Lea");
    const declined = await lea.as.mutation(api.loans.request, { toolId, startDate: "2026-12-01", endDate: "2026-12-02" });
    await owner.as.mutation(api.loans.decline, { loanId: declined });
    const cancelled = await lea.as.mutation(api.loans.request, { toolId, startDate: "2026-12-05", endDate: "2026-12-06" });
    await lea.as.mutation(api.loans.cancel, { loanId: cancelled });
    const rows = (await outbox(t)).map((r) => [r.type, r.payload.recipient.firstName, r.payload.counterpart]);
    expect(rows).toEqual([
      ["loan.requested", "Maya", { firstName: "Tom" }],
      ["loan.approved", "Tom", { firstName: "Maya" }],
      ["loan.returned", "Tom", { firstName: "Maya" }],
      ["loan.requested", "Maya", { firstName: "Lea" }],
      ["loan.declined", "Lea", { firstName: "Maya" }],
      ["loan.requested", "Maya", { firstName: "Lea" }],
      ["loan.cancelled", "Maya", { firstName: "Lea" }],
    ]);
    for (const row of await outbox(t)) expect(JSON.stringify(row.payload.counterpart)).not.toContain("@");
  });

  test("a listing removed by an admin names the owner to the borrower", async () => {
    const t = setup();
    const { toolId } = await pendingLoan(t);
    const admin = await member(t, "Ada", { admin: true });
    await admin.as.mutation(api.tools.adminRemove, { toolId });
    const cancelled = (await outbox(t)).find((r) => r.type === "loan.cancelled")!;
    expect([cancelled.payload.recipient.firstName, cancelled.payload.counterpart]).toEqual(["Tom", { firstName: "Maya" }]);
  });

  test("a failed mutation enqueues nothing", async () => {
    const t = setup();
    const { borrower, loanId } = await pendingLoan(t);
    await borrower.as.mutation(api.loans.approve, { loanId }).catch(() => undefined);
    expect(await outbox(t)).toHaveLength(1);
  });
});

describe("delivery", () => {
  test("posts a signed payload; n8n can verify it; the stored copy drops the e-mail", async () => {
    const t = setup();
    const calls = mockFetch(() => new Response("ok", { status: 200 }));
    await pendingLoan(t);
    await runDue(t);

    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    const headers = init.headers as Record<string, string>;
    expect(url).toBe(URL);
    const body = init.body as string;
    const verified = await verifySignature({
      secret: SECRET,
      timestamp: headers["X-LendLoop-Timestamp"],
      signature: headers["X-LendLoop-Signature"],
      input: (ts) => bodySigningInput(ts, new TextEncoder().encode(body)),
    });
    expect(verified).toEqual({ ok: true });
    expect(JSON.parse(body).recipient.email).toBe("maya@lendloop.example");

    const [row] = await outbox(t);
    expect(headers["X-LendLoop-Event-Id"]).toBe(row.eventId);
    expect(row.status).toBe("delivered");
    expect(row.attempts).toBe(1);
    expect(row.payload.recipient).toEqual({ firstName: "Maya" });
  });

  test("non-2xx is retried with exponential backoff, each failure recorded, dead after the last attempt", async () => {
    const t = setup();
    const calls = mockFetch(() => new Response("down", { status: 503 }));
    await pendingLoan(t);
    await runDue(t);

    for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {
      const [row] = await outbox(t);
      expect(row.status).toBe("pending");
      expect(row.attempts).toBe(attempt);
      expect(row.lastError).toBe("HTTP 503");
      const wait = row.nextAttemptAt - Date.now();
      expect(wait).toBeGreaterThan(RETRY_DELAYS_MS[attempt - 1] - 50);
      expect(wait).toBeLessThanOrEqual(RETRY_DELAYS_MS[attempt - 1]);
      // Not retried before the backoff has passed.
      await runDue(t, wait - 100);
      expect(calls).toHaveLength(attempt);
      await runDue(t, 100);
      expect(calls).toHaveLength(attempt + 1);
    }

    const [row] = await outbox(t);
    expect(row.status).toBe("dead");
    expect(row.attempts).toBe(MAX_ATTEMPTS);
    const failures = await events(t, "delivery_failed");
    expect(failures).toHaveLength(MAX_ATTEMPTS);
    expect(failures.map((e) => e.status)).toEqual(["retried", "retried", "retried", "retried", "failed"]);
    const [notification] = await events(t, "request_notification");
    expect(notification.status).toBe("failed");

    // No further attempts after dead.
    await runDue(t, 24 * 60 * 60_000);
    expect(calls).toHaveLength(MAX_ATTEMPTS);
  });

  test("a network error is a failure too and recovers on the next attempt", async () => {
    const t = setup();
    let fail = true;
    mockFetch(() => {
      if (fail) throw new TypeError("fetch failed");
      return new Response("ok");
    });
    await pendingLoan(t);
    await runDue(t);
    expect((await outbox(t))[0].lastError).toMatch(/^Network error/);
    fail = false;
    await runDue(t, RETRY_DELAYS_MS[0]);
    const [row] = await outbox(t);
    expect(row.status).toBe("delivered");
    expect(row.attempts).toBe(2);
    expect((await events(t, "request_notification"))[0].status).toBe("queued");
  });

  test("a hanging webhook times out and is retried", async () => {
    const t = setup();
    vi.stubEnv("N8N_DELIVERY_TIMEOUT_MS", "1000");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      ),
    );
    await pendingLoan(t);
    const [pending] = await outbox(t);
    // Actions in convex-test use real timers for their own setTimeout, so run this one for real.
    vi.useRealTimers();
    await t.action(internal.outbox.deliver, { outboxId: pending._id });
    const [row] = await outbox(t);
    expect(row.lastError).toBe("Timeout after 1 s");
    expect(row.attempts).toBe(1);
    expect(row.status).toBe("pending");
    expect(DELIVERY_TIMEOUT_MS).toBe(10_000);
  });

  test("missing configuration is recorded as a failure, not swallowed", async () => {
    const t = setup();
    vi.stubEnv("N8N_REQUEST_WEBHOOK_URL", "");
    const calls = mockFetch(() => new Response("ok"));
    await pendingLoan(t);
    await runDue(t);
    expect(calls).toHaveLength(0);
    const [row] = await outbox(t);
    expect(row.lastError).toMatch(/^Not configured/);
    expect(await events(t, "delivery_failed")).toHaveLength(1);
  });

  test("an admin can put a dead delivery back into the queue", async () => {
    const t = setup();
    let status = 500;
    mockFetch(() => new Response("", { status }));
    await pendingLoan(t);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [dead] = await outbox(t);
    expect(dead.status).toBe("dead");
    const admin = await member(t, "Ada", { admin: true });
    expect((await admin.as.query(api.admin.automationHealth, {})).outbox.dead).toBe(1);
    status = 200;
    await admin.as.mutation(api.admin.retryDelivery, { outboxId: dead._id });
    await runDue(t);
    expect((await outbox(t))[0].status).toBe("delivered");
  });
});
