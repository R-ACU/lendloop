/** Signed n8n endpoints: signature checks, overdue query, idempotent write-backs. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { bodySigningInput, getSigningInput, signatureHeader } from "../../convex/lib/hmac";
import { day, member, pendingLoan, setup, TODAY, type T } from "./helpers";

const SECRET = "test-inbound-secret";

beforeEach(() => vi.stubEnv("LENDLOOP_INBOUND_SECRET", SECRET));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const nowSeconds = () => String(Math.floor(Date.now() / 1000));

async function signedPost(t: T, path: string, body: unknown, options: { secret?: string; timestamp?: string; tamper?: (raw: string) => string } = {}) {
  const raw = JSON.stringify(body);
  const timestamp = options.timestamp ?? nowSeconds();
  const signature = await signatureHeader(options.secret ?? SECRET, bodySigningInput(timestamp, new TextEncoder().encode(raw)));
  return await t.fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-LendLoop-Timestamp": timestamp, "X-LendLoop-Signature": signature },
    body: options.tamper ? options.tamper(raw) : raw,
  });
}

async function signedGet(t: T, path: string, options: { secret?: string; timestamp?: string } = {}) {
  const timestamp = options.timestamp ?? nowSeconds();
  const signature = await signatureHeader(options.secret ?? SECRET, getSigningInput(timestamp, "GET", path));
  return await t.fetch(path, { method: "GET", headers: { "X-LendLoop-Timestamp": timestamp, "X-LendLoop-Signature": signature } });
}

/** Loans in every state; returns the two that are overdue today. */
async function board(t: T) {
  const maya = await member(t, "Maya");
  const tom = await member(t, "Tom");
  const tool = (name: string) =>
    maya.as.mutation(api.tools.create, { name, category: "garden", condition: "good", description: "" });
  const insert = (toolId: Id<"tools">, startDate: string, endDate: string, status: "approved" | "pending" | "returned") =>
    t.run(async (ctx) =>
      ctx.db.insert("loans", { toolId, ownerId: maya.id, borrowerId: tom.id, startDate, endDate, status, requestedAt: Date.now() }),
    );
  const overdue2 = await insert(await tool("Saw"), day(-7), day(-2), "approved");
  const overdue1 = await insert(await tool("Stove"), day(-6), day(-1), "approved");
  await insert(await tool("Drill"), day(-2), TODAY, "approved"); // due back today: not overdue yet
  await insert(await tool("Tent"), day(2), day(4), "approved"); // upcoming
  await insert(await tool("Mixer"), day(-9), day(-5), "returned"); // returned late, done
  await insert(await tool("Rake"), day(1), day(2), "pending");
  return { overdue2, overdue1 };
}

const reminders = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query("automationEvents").collect()).filter((e) => e.kind === "overdue_reminder"));
const rejections = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query("auditLog").collect()).filter((e) => e.action === "signature.rejected"));

describe("signature checks", () => {
  test("accepts a valid signature", async () => {
    const t = setup();
    expect((await signedGet(t, "/n8n/overdue-loans")).status).toBe(200);
  });

  test("rejects a wrong secret and logs it", async () => {
    const t = setup();
    const response = await signedGet(t, "/n8n/overdue-loans", { secret: "someone-elses-secret" });
    expect(response.status).toBe(401);
    const [entry] = await rejections(t);
    expect(entry).toMatchObject({ targetId: "/n8n/overdue-loans", detail: "bad_signature" });
  });

  test("rejects a tampered body", async () => {
    const t = setup();
    const { overdue1 } = await board(t);
    const response = await signedPost(
      t,
      "/n8n/reminder-status",
      { loanId: overdue1, reminderDate: TODAY, status: "failed" },
      { tamper: (raw) => raw.replace("failed", "sent") },
    );
    expect(response.status).toBe(401);
    expect(await reminders(t)).toEqual([]);
  });

  test("rejects a timestamp older than 5 minutes and one from the future", async () => {
    const t = setup();
    const old = String(Math.floor(Date.now() / 1000) - 301);
    const future = String(Math.floor(Date.now() / 1000) + 301);
    expect((await signedGet(t, "/n8n/overdue-loans", { timestamp: old })).status).toBe(401);
    expect((await signedGet(t, "/n8n/overdue-loans", { timestamp: future })).status).toBe(401);
    expect((await rejections(t)).map((r) => r.detail)).toEqual(["stale_timestamp", "stale_timestamp"]);
  });

  test("rejects missing headers and a GET signed for another path", async () => {
    const t = setup();
    expect((await t.fetch("/n8n/overdue-loans", { method: "GET" })).status).toBe(401);
    const timestamp = nowSeconds();
    const signature = await signatureHeader(SECRET, getSigningInput(timestamp, "GET", "/n8n/other"));
    const response = await t.fetch("/n8n/overdue-loans", {
      method: "GET",
      headers: { "X-LendLoop-Timestamp": timestamp, "X-LendLoop-Signature": signature },
    });
    expect(response.status).toBe(401);
  });

  test("fails closed when the secret is not configured", async () => {
    const t = setup();
    vi.stubEnv("LENDLOOP_INBOUND_SECRET", "");
    expect((await signedGet(t, "/n8n/overdue-loans")).status).toBe(401);
  });

  test("signed but invalid bodies are refused with 400", async () => {
    const t = setup();
    expect((await signedPost(t, "/n8n/reminder-status", { loanId: "x", reminderDate: "today", status: "sent" })).status).toBe(400);
    expect((await signedPost(t, "/n8n/notification-status", { eventId: "not-a-uuid", loanId: "x", status: "sent" })).status).toBe(400);
  });
});

describe("overdue loans", () => {
  test("returns exactly the approved loans whose end date is before today, with minimal fields", async () => {
    const t = setup();
    const { overdue1, overdue2 } = await board(t);
    const loans = (await (await signedGet(t, "/n8n/overdue-loans")).json()) as Array<Record<string, unknown>>;
    expect(loans.map((l) => [l.loanId, l.daysOverdue]).sort()).toEqual([
      [overdue1, 1],
      [overdue2, 2],
    ].sort());
    expect(Object.keys(loans[0]).sort()).toEqual(["borrower", "daysOverdue", "endDate", "loanId", "owner", "tool"]);
    expect(loans[0].borrower).toEqual({ firstName: "Tom", email: "tom@lendloop.example" });
    // The reminder names the owner; only the first name, never their address.
    expect(loans[0].owner).toEqual({ firstName: "Maya" });
  });
});

describe("idempotent write-backs", () => {
  test("reminder-status twice on the same day creates one record", async () => {
    const t = setup();
    const { overdue1 } = await board(t);
    const body = { loanId: overdue1, reminderDate: TODAY, status: "sent" };
    const first = await signedPost(t, "/n8n/reminder-status", body);
    const second = await signedPost(t, "/n8n/reminder-status", body);
    expect(await first.json()).toEqual({ ok: true, duplicate: false });
    expect(await second.json()).toEqual({ ok: true, duplicate: true });
    const rows = await reminders(t);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ idempotencyKey: `reminder:${overdue1}:${TODAY}`, status: "sent" });
  });

  test("a failed reminder retried successfully updates the same record; the next day is a new one", async () => {
    const t = setup();
    const { overdue1 } = await board(t);
    await signedPost(t, "/n8n/reminder-status", { loanId: overdue1, reminderDate: TODAY, status: "failed" });
    await signedPost(t, "/n8n/reminder-status", { loanId: overdue1, reminderDate: TODAY, status: "sent" });
    expect((await reminders(t)).map((r) => r.status)).toEqual(["sent"]);
    vi.setSystemTime(Date.now() + 86_400_000);
    await signedPost(t, "/n8n/reminder-status", { loanId: overdue1, reminderDate: day(1), status: "sent" });
    expect(await reminders(t)).toHaveLength(2);
  });

  test("the reminder shows up as loan activity for the lender", async () => {
    const t = setup();
    const { overdue1 } = await board(t);
    await signedPost(t, "/n8n/reminder-status", { loanId: overdue1, reminderDate: TODAY, status: "sent" });
    const maya = t.withIdentity({ issuer: "https://clerk.test", subject: "user_maya", tokenIdentifier: "https://clerk.test|user_maya" });
    const listing = (await maya.query(api.loans.myListings, {})).find((x) => x.name === "Stove");
    expect(listing?.loans[0].activity[0]).toMatchObject({ kind: "overdue_reminder", status: "sent" });
  });

  test("unknown loans and implausible dates are refused", async () => {
    const t = setup();
    const { overdue1 } = await board(t);
    expect((await signedPost(t, "/n8n/reminder-status", { loanId: "jh7000000000000000000000000000", reminderDate: TODAY, status: "sent" })).status).toBe(404);
    expect((await signedPost(t, "/n8n/reminder-status", { loanId: overdue1, reminderDate: day(5), status: "sent" })).status).toBe(400);
  });

  test("notification-status twice creates one record", async () => {
    const t = setup();
    const { loanId } = await pendingLoan(t);
    const [row] = await t.run(async (ctx) => await ctx.db.query("outbox").collect());
    const body = { eventId: row.eventId, loanId, status: "sent" };
    expect(await (await signedPost(t, "/n8n/notification-status", body)).json()).toEqual({ ok: true, duplicate: false });
    expect(await (await signedPost(t, "/n8n/notification-status", body)).json()).toEqual({ ok: true, duplicate: true });
    const events = await t.run(async (ctx) =>
      (await ctx.db.query("automationEvents").collect()).filter((e) => e.kind === "request_notification"),
    );
    expect(events).toHaveLength(1);
    expect(events[0].status).toBe("sent");
  });

  test("notification-status for an unknown event or a mismatched loan is refused", async () => {
    const t = setup();
    const { loanId } = await pendingLoan(t);
    const [row] = await t.run(async (ctx) => await ctx.db.query("outbox").collect());
    const unknown = { eventId: "6c1f3c56-1f7a-4a39-9d1d-2f5e1c1d0b11", loanId, status: "sent" };
    expect((await signedPost(t, "/n8n/notification-status", unknown)).status).toBe(404);
    const mismatch = { eventId: row.eventId, loanId: "jh7000000000000000000000000000", status: "sent" };
    expect((await signedPost(t, "/n8n/notification-status", mismatch)).status).toBe(404);
  });

  test("workflow-error is stored once per execution and shown in automation health", async () => {
    const t = setup();
    const body = { workflow: "Overdue reminders", execution: "1234", node: "Send reminder", message: "SMTP down" };
    await signedPost(t, "/n8n/workflow-error", body);
    const again = await signedPost(t, "/n8n/workflow-error", body);
    expect(await again.json()).toEqual({ ok: true, duplicate: true });
    const admin = await member(t, "Ada", { admin: true });
    const health = await admin.as.query(api.admin.automationHealth, {});
    expect(health.workflowErrors).toHaveLength(1);
    expect(health.workflowErrors[0].detail).toBe("Overdue reminders / Send reminder: SMTP down");
  });

  test("workflow-error with a new reportId is kept after n8n restarts its execution ids", async () => {
    const t = setup();
    const base = { workflow: "Overdue reminders", execution: "1", node: "Send reminder", message: "SMTP down" };
    await signedPost(t, "/n8n/workflow-error", { ...base, reportId: "7-1764230400000" });
    const retry = await signedPost(t, "/n8n/workflow-error", { ...base, reportId: "7-1764230400000" });
    expect(await retry.json()).toEqual({ ok: true, duplicate: true });
    const afterReset = await signedPost(t, "/n8n/workflow-error", { ...base, reportId: "1-1764316800000" });
    expect(await afterReset.json()).toEqual({ ok: true, duplicate: false });
    const admin = await member(t, "Ada", { admin: true });
    const health = await admin.as.query(api.admin.automationHealth, {});
    expect(health.workflowErrors).toHaveLength(2);
  });
});
