/** Date validation, overlap rules, status transitions and the borrow rate limit. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { day, errorCode, listTool, member, pendingLoan, setup, TODAY, type T } from "./helpers";

afterEach(() => vi.useRealTimers());

async function lenderAndBorrower(t: T) {
  const owner = await member(t, "Maya");
  const borrower = await member(t, "Tom");
  const toolId = await listTool(owner);
  const request = (startDate: string, endDate: string, who = borrower) =>
    who.as.mutation(api.loans.request, { toolId, startDate, endDate });
  return { owner, borrower, toolId, request };
}

describe("date validation", () => {
  test("rejects malformed and impossible dates", async () => {
    const t = setup();
    const { request } = await lenderAndBorrower(t);
    expect(await errorCode(request("28.11.2026", day(2)))).toBe("INVALID");
    expect(await errorCode(request("2026-02-30", "2026-03-01"))).toBe("INVALID");
    expect(await errorCode(request(day(1), "tomorrow"))).toBe("INVALID");
  });

  test("rejects a start date in the past, accepts today", async () => {
    const t = setup();
    const { request } = await lenderAndBorrower(t);
    expect(await errorCode(request(day(-1), day(2)))).toBe("INVALID");
    expect(await errorCode(request(TODAY, TODAY))).toBe("NO_ERROR");
  });

  test("rejects an end date before the start date", async () => {
    const t = setup();
    const { request } = await lenderAndBorrower(t);
    expect(await errorCode(request(day(5), day(4)))).toBe("INVALID");
  });

  test("allows at most 30 days", async () => {
    const t = setup();
    const { request } = await lenderAndBorrower(t);
    expect(await errorCode(request(day(1), day(31)))).toBe("INVALID");
    expect(await errorCode(request(day(1), day(30)))).toBe("NO_ERROR");
  });

  test("rejects a note over 300 characters", async () => {
    const t = setup();
    const { borrower, toolId } = await lenderAndBorrower(t);
    expect(
      await errorCode(borrower.as.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2), note: "x".repeat(301) })),
    ).toBe("INVALID");
  });
});

describe("overlap", () => {
  test("a request can't overlap an approved loan (inclusive days)", async () => {
    const t = setup();
    const { owner, request } = await lenderAndBorrower(t);
    const lea = await member(t, "Lea");
    const loanId = await request(day(2), day(4));
    await owner.as.mutation(api.loans.approve, { loanId });
    expect(await errorCode(request(day(4), day(6), lea))).toBe("CONFLICT");
    expect(await errorCode(request(day(0), day(2), lea))).toBe("CONFLICT");
    expect(await errorCode(request(day(5), day(6), lea))).toBe("NO_ERROR");
    expect(await errorCode(request(day(0), day(1), lea))).toBe("NO_ERROR");
  });

  test("the same borrower can't ask twice for overlapping days", async () => {
    const t = setup();
    const { request } = await lenderAndBorrower(t);
    await request(day(1), day(3));
    expect(await errorCode(request(day(3), day(5)))).toBe("CONFLICT");
  });

  test("different borrowers may request overlapping days; approving one declines the others", async () => {
    const t = setup();
    const { owner, request } = await lenderAndBorrower(t);
    const lea = await member(t, "Lea");
    const sam = await member(t, "Sam");
    const tom = await request(day(1), day(3));
    const leaLoan = await request(day(2), day(4), lea);
    const samLoan = await request(day(8), day(9), sam);
    await owner.as.mutation(api.loans.approve, { loanId: tom });
    expect((await lea.as.query(api.loans.get, { loanId: leaLoan }))?.status).toBe("declined");
    expect((await sam.as.query(api.loans.get, { loanId: samLoan }))?.status).toBe("pending");
  });

  test("the approve mutation itself refuses an overlap with an approved loan", async () => {
    const t = setup();
    const { owner, borrower, toolId, loanId } = await pendingLoan(t, day(1), day(3));
    // An approved loan that appeared after the request was made (written directly, bypassing request).
    await t.run(async (ctx) => {
      await ctx.db.insert("loans", {
        toolId,
        ownerId: owner.id,
        borrowerId: borrower.id,
        startDate: day(3),
        endDate: day(5),
        status: "approved",
        requestedAt: Date.now(),
      });
    });
    expect(await errorCode(owner.as.mutation(api.loans.approve, { loanId }))).toBe("CONFLICT");
  });

  test("an expired request can't be approved", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t, day(1), day(2));
    vi.setSystemTime(new Date(Date.parse(`${day(3)}T09:00:00Z`)));
    expect(await errorCode(owner.as.mutation(api.loans.approve, { loanId }))).toBe("CONFLICT");
  });
});

describe("status transitions", () => {
  test("only pending requests can be approved, declined or cancelled; only approved loans returned", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t);
    expect(await errorCode(owner.as.mutation(api.loans.markReturned, { loanId }))).toBe("CONFLICT");
    await owner.as.mutation(api.loans.decline, { loanId });
    expect(await errorCode(owner.as.mutation(api.loans.approve, { loanId }))).toBe("CONFLICT");
    expect(await errorCode(borrower.as.mutation(api.loans.cancel, { loanId }))).toBe("CONFLICT");
  });

  test("phases: upcoming, active, overdue, returned", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t, day(1), day(2));
    await owner.as.mutation(api.loans.approve, { loanId });
    const phase = async () => (await borrower.as.query(api.loans.get, { loanId }))?.phase;
    expect(await phase()).toBe("upcoming");
    vi.setSystemTime(new Date(Date.parse(`${day(2)}T12:00:00Z`)));
    expect(await phase()).toBe("active");
    vi.setSystemTime(new Date(Date.parse(`${day(3)}T12:00:00Z`)));
    expect(await phase()).toBe("overdue");
    await owner.as.mutation(api.loans.markReturned, { loanId });
    expect(await phase()).toBe("returned");
  });

  test("availability in the browse list follows the loans", async () => {
    const t = setup();
    const { owner, borrower, loanId, toolId } = await pendingLoan(t, TODAY, day(2));
    const state = async () => (await borrower.as.query(api.tools.list, {})).find((x) => x._id === toolId)?.availability.state;
    expect(await state()).toBe("requested");
    await owner.as.mutation(api.loans.approve, { loanId });
    expect(await state()).toBe("on_loan");
    vi.setSystemTime(new Date(Date.parse(`${day(4)}T12:00:00Z`)));
    expect(await state()).toBe("overdue");
    await owner.as.mutation(api.loans.markReturned, { loanId });
    expect(await state()).toBe("available");
  });

  test("category filter returns only that category", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    await listTool(maya, "Drill");
    await maya.as.mutation(api.tools.create, { name: "Rake", category: "garden", condition: "good", description: "" });
    const garden = await maya.as.query(api.tools.list, { category: "garden" });
    expect(garden.map((x) => x.name)).toEqual(["Rake"]);
    expect(await maya.as.query(api.tools.list, {})).toHaveLength(2);
  });
});

describe("rate limit", () => {
  test("at most 10 borrow requests per user and hour", async () => {
    const t = setup();
    const owner = await member(t, "Maya");
    const borrower = await member(t, "Tom");
    const tools: Id<"tools">[] = [];
    for (let i = 0; i < 11; i++) tools.push(await listTool(owner, `Tool ${i}`));
    for (let i = 0; i < 10; i++) {
      await borrower.as.mutation(api.loans.request, { toolId: tools[i], startDate: day(1), endDate: day(2) });
    }
    expect(await errorCode(borrower.as.mutation(api.loans.request, { toolId: tools[10], startDate: day(1), endDate: day(2) }))).toBe(
      "RATE_LIMITED",
    );
    vi.setSystemTime(Date.now() + 61 * 60_000);
    expect(
      await errorCode(borrower.as.mutation(api.loans.request, { toolId: tools[10], startDate: day(1), endDate: day(2) })),
    ).toBe("NO_ERROR");
  });
});
