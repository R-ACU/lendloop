/**
 * Handover per loan: a free-text note on where and how a tool changes hands, plus an optional
 * time. Only the owner sets it (when approving), only owner and borrower read it, it is deleted
 * when the loan ends, and n8n never gets any of it.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorCode, member, pendingLoan, setup, type T } from "./helpers";

const NOTE = "Blue gate, 14 Palm St, after 5 pm";

beforeEach(() => {
  vi.stubEnv("LENDLOOP_OUTBOUND_SECRET", "test-outbound-secret");
  vi.stubEnv("N8N_REQUEST_WEBHOOK_URL", "https://n8n.test/webhook/lendloop-request");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** The stored handover, or null when the loan has none (the field is gone, not just emptied). */
const stored = (t: T, loanId: Id<"loans">) =>
  t.run(async (ctx) => {
    const loan = await ctx.db.get(loanId);
    return loan && "handover" in loan && loan.handover !== undefined ? loan.handover : null;
  });

describe("setting it", () => {
  test("only the owner can set a handover, and only when approving", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t);
    const stranger = await member(t, "Sam");
    const handover = { note: NOTE };
    expect(await errorCode(borrower.as.mutation(api.loans.approve, { loanId, handover }))).toBe("FORBIDDEN");
    expect(await errorCode(stranger.as.mutation(api.loans.approve, { loanId, handover }))).toBe("NOT_FOUND");
    expect(await stored(t, loanId)).toBeNull();

    await owner.as.mutation(api.loans.approve, { loanId, handover: { note: `  ${NOTE}  `, time: "  Sat 10 to 12 " } });
    expect(await stored(t, loanId)).toEqual({ note: NOTE, time: "Sat 10 to 12" });
  });

  test("the note is required, trimmed and 1 to 140 characters; the time at most 40; no spot field", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    const approve = (handover: unknown) => owner.as.mutation(api.loans.approve, { loanId, handover } as never);
    expect(await errorCode(approve({}))).toMatch(/^THROWN/);
    expect(await errorCode(approve({ note: "" }))).toBe("INVALID");
    expect(await errorCode(approve({ note: "   " }))).toBe("INVALID");
    expect(await errorCode(approve({ note: "x".repeat(141) }))).toBe("INVALID");
    expect(await errorCode(approve({ note: NOTE, time: "x".repeat(41) }))).toBe("INVALID");
    expect(await errorCode(approve({ spot: "library_steps", note: NOTE }))).toMatch(/^THROWN/);
    expect(await stored(t, loanId)).toBeNull();
    await approve({ note: ` ${"x".repeat(140)} ` });
    expect(await stored(t, loanId)).toEqual({ note: "x".repeat(140) });
  });

  test("a one-character note and a 40-character time are accepted", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { note: "A", time: "y".repeat(40) } });
    expect(await stored(t, loanId)).toEqual({ note: "A", time: "y".repeat(40) });
  });
});

describe("reading it", () => {
  test("only owner and borrower see it; admins see only that there is one; nobody else sees anything", async () => {
    const t = setup();
    const { owner, borrower, toolId, loanId } = await pendingLoan(t);
    const stranger = await member(t, "Sam");
    const admin = await member(t, "Ada", { admin: true });
    await owner.as.mutation(api.loans.approve, { loanId, handover: { note: NOTE, time: "Sat 10 to 12" } });
    const expected = { note: NOTE, time: "Sat 10 to 12" };

    expect((await owner.as.query(api.loans.get, { loanId }))?.handover).toEqual(expected);
    expect((await borrower.as.query(api.loans.get, { loanId }))?.handover).toEqual(expected);
    expect((await borrower.as.query(api.loans.myRequests, {}))[0].handover).toEqual(expected);
    expect((await owner.as.query(api.loans.myListings, {}))[0].loans[0].handover).toEqual(expected);
    expect((await borrower.as.query(api.tools.get, { toolId }))?.myLoans[0].handover).toEqual(expected);

    expect(await stranger.as.query(api.loans.get, { loanId })).toBeNull();
    const asAdmin = await admin.as.query(api.loans.get, { loanId });
    expect(asAdmin?.handover).toBeNull();
    expect(asAdmin?.hasHandover).toBe(true);
    const all = await admin.as.query(api.loans.allLoans, {});
    expect(all[0].hasHandover).toBe(true);

    // Every other view: no note, no time.
    const others = [
      all,
      await t.query(api.tools.listPublic, {}),
      await stranger.as.query(api.tools.get, { toolId }),
      await stranger.as.query(api.tools.list, {}),
      await stranger.as.query(api.users.profile, { userId: owner.id }),
      await stranger.as.query(api.loans.recentActivity, {}),
      await admin.as.query(api.admin.members, {}),
    ];
    for (const view of others) expect(JSON.stringify(view)).not.toMatch(/Blue gate|Sat 10|handover"/);
  });
});

describe("deleting it", () => {
  test("marking the loan returned deletes the handover", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { note: NOTE } });
    await owner.as.mutation(api.loans.markReturned, { loanId });
    expect(await stored(t, loanId)).toBeNull();
    expect(JSON.stringify(await t.run(async (ctx) => await ctx.db.get(loanId)))).not.toContain("Blue gate");
  });

  test("decline, cancel and listing removal delete it too (even if one was planted on a request)", async () => {
    const t = setup();
    const plant = (loanId: Id<"loans">) => t.run(async (ctx) => ctx.db.patch(loanId, { handover: { note: NOTE } }));

    const a = await pendingLoan(t);
    await plant(a.loanId);
    await a.owner.as.mutation(api.loans.decline, { loanId: a.loanId });
    expect(await stored(t, a.loanId)).toBeNull();

    const tom = a.borrower;
    const second = await tom.as.mutation(api.loans.request, { toolId: a.toolId, startDate: "2026-12-10", endDate: "2026-12-11" });
    await plant(second);
    await tom.as.mutation(api.loans.cancel, { loanId: second });
    expect(await stored(t, second)).toBeNull();

    const third = await tom.as.mutation(api.loans.request, { toolId: a.toolId, startDate: "2026-12-12", endDate: "2026-12-13" });
    await plant(third);
    await a.owner.as.mutation(api.tools.remove, { toolId: a.toolId });
    expect(await stored(t, third)).toBeNull();
  });
});

describe("n8n payload", () => {
  const approvedPayload = async (t: T, loanId: Id<"loans">) =>
    t.run(async (ctx) => (await ctx.db.query("outbox").collect()).find((r) => r.loanId === loanId && r.type === "loan.approved")!.payload);

  test("the approval payload carries nothing about the handover: no note, no time, no field", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { note: NOTE, time: "Sat 10 to 12" } });
    const payload = await approvedPayload(t, loanId);
    expect(payload).not.toHaveProperty("handover");
    expect(JSON.stringify(payload)).not.toMatch(/Blue gate|Sat 10|handover|spot/i);
  });

  test("no other event about that loan carries it either", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { note: NOTE, time: "Sat 10 to 12" } });
    await owner.as.mutation(api.loans.markReturned, { loanId });
    const rows = await t.run(async (ctx) => (await ctx.db.query("outbox").collect()).filter((r) => r.loanId === loanId));
    expect(rows.map((r) => r.type).sort()).toEqual(["loan.approved", "loan.requested", "loan.returned"]);
    for (const row of rows) expect(JSON.stringify(row.payload)).not.toMatch(/Blue gate|Sat 10|handover/i);
  });
});
