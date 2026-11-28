/**
 * Handover per loan: where a tool changes hands. Only the owner sets it (when approving), only
 * owner and borrower read it, it is deleted when the loan ends, and n8n gets at most the name of
 * a public spot, never the note.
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
    const handover = { spot: "my_place" as const, note: NOTE };
    expect(await errorCode(borrower.as.mutation(api.loans.approve, { loanId, handover }))).toBe("FORBIDDEN");
    expect(await errorCode(stranger.as.mutation(api.loans.approve, { loanId, handover }))).toBe("NOT_FOUND");
    expect(await stored(t, loanId)).toBeNull();

    await owner.as.mutation(api.loans.approve, { loanId, handover: { ...handover, time: "  Sat 10 to 12 " } });
    expect(await stored(t, loanId)).toEqual({ spot: "my_place", note: NOTE, time: "Sat 10 to 12" });
  });

  test("a place needs a short note; public spots take none; unknown spots are refused", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    const approve = (handover: unknown) => owner.as.mutation(api.loans.approve, { loanId, handover } as never);
    expect(await errorCode(approve({ spot: "my_place" }))).toBe("INVALID");
    expect(await errorCode(approve({ spot: "my_place", note: "   " }))).toBe("INVALID");
    expect(await errorCode(approve({ spot: "my_place", note: "x".repeat(141) }))).toBe("INVALID");
    expect(await errorCode(approve({ spot: "library_steps", note: NOTE }))).toBe("INVALID");
    expect(await errorCode(approve({ spot: "library_steps", time: "x".repeat(41) }))).toBe("INVALID");
    expect(await errorCode(approve({ spot: "14 Palm St" }))).toMatch(/^THROWN/);
    expect(await stored(t, loanId)).toBeNull();
    await approve({ spot: "library_steps" });
    expect(await stored(t, loanId)).toEqual({ spot: "library_steps" });
  });
});

describe("reading it", () => {
  test("only owner and borrower see it; admins see only that there is one; nobody else sees anything", async () => {
    const t = setup();
    const { owner, borrower, toolId, loanId } = await pendingLoan(t);
    const stranger = await member(t, "Sam");
    const admin = await member(t, "Ada", { admin: true });
    await owner.as.mutation(api.loans.approve, { loanId, handover: { spot: "my_place", note: NOTE, time: "Sat 10 to 12" } });
    const expected = { spot: "my_place", note: NOTE, time: "Sat 10 to 12" };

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

    // Every other view: no note, no spot.
    const others = [
      all,
      await t.query(api.tools.listPublic, {}),
      await stranger.as.query(api.tools.get, { toolId }),
      await stranger.as.query(api.tools.list, {}),
      await stranger.as.query(api.users.profile, { userId: owner.id }),
      await stranger.as.query(api.loans.recentActivity, {}),
      await admin.as.query(api.admin.members, {}),
    ];
    for (const view of others) expect(JSON.stringify(view)).not.toMatch(/Blue gate|my_place|handover"/);
  });
});

describe("deleting it", () => {
  test("marking the loan returned deletes the handover", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { spot: "my_place", note: NOTE } });
    await owner.as.mutation(api.loans.markReturned, { loanId });
    expect(await stored(t, loanId)).toBeNull();
    expect(JSON.stringify(await t.run(async (ctx) => await ctx.db.get(loanId)))).not.toContain("Blue gate");
  });

  test("decline, cancel and listing removal delete it too (even if one was planted on a request)", async () => {
    const t = setup();
    const plant = (loanId: Id<"loans">) => t.run(async (ctx) => ctx.db.patch(loanId, { handover: { spot: "my_place", note: NOTE } }));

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

  test("a handover at the owner's place sends nothing about it: no note, no time, no spot", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { spot: "my_place", note: NOTE, time: "Sat 10 to 12" } });
    const payload = await approvedPayload(t, loanId);
    expect(payload.handover).toBeUndefined();
    expect(JSON.stringify(payload)).not.toMatch(/Blue gate|Sat 10|my_place/);
  });

  test("a public spot sends only its name", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId, handover: { spot: "library_steps", time: "Sat 10 to 12" } });
    const payload = await approvedPayload(t, loanId);
    expect(payload.handover).toEqual({ spot: "Library steps" });
    expect(JSON.stringify(payload)).not.toContain("Sat 10");
  });
});
