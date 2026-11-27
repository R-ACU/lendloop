/** Read models added for the UI: activity feed, decided requests, member history and lend counts. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { day, errorCode, listTool, member, pendingLoan, setup } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("loans.recentActivity", () => {
  test("needs a signed-in member", async () => {
    const t = setup();
    expect(await errorCode(t.query(api.loans.recentActivity, {}))).toBe("UNAUTHENTICATED");
  });

  test("shows lending, returns and new listings with first names only, never e-mail addresses", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t, day(0), day(2));
    await owner.as.mutation(api.loans.approve, { loanId });
    await owner.as.mutation(api.loans.markReturned, { loanId });

    const feed = await borrower.as.query(api.loans.recentActivity, {});
    expect(feed.map((e) => e.kind).sort()).toEqual(["lent", "listed", "returned"]);
    const lent = feed.find((e) => e.kind === "lent")!;
    expect(lent.actor.firstName).toBe("Maya");
    expect(lent.other?.firstName).toBe("Tom");
    expect(lent.isMe).toEqual({ actor: false, other: true });
    const returned = feed.find((e) => e.kind === "returned")!;
    expect(returned.actor.firstName).toBe("Tom");
    expect(Object.keys(lent.actor).sort()).toEqual(["_id", "accent", "avatarUrl", "firstName", "trustedLender"]);
    expect(JSON.stringify(feed)).not.toContain("@lendloop.example");
    // Pending, declined and cancelled requests are nobody else's business.
    const other = await member(t, "Lea");
    const toolId = await listTool(owner, "Hedge trimmer");
    await other.as.mutation(api.loans.request, { toolId, startDate: day(3), endDate: day(4) });
    const after = await other.as.query(api.loans.recentActivity, {});
    expect(after.filter((e) => e.kind === "lent")).toHaveLength(1);
  });

  test("leaves out removed listings", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    await maya.as.mutation(api.tools.remove, { toolId });
    expect(await maya.as.query(api.loans.recentActivity, {})).toEqual([]);
  });
});

describe("loans.recentlyDecided", () => {
  test("lists only decisions on the caller's own tools, newest first", async () => {
    const t = setup();
    const { owner, borrower, toolId, loanId } = await pendingLoan(t, day(1), day(2));
    await owner.as.mutation(api.loans.approve, { loanId });
    vi.advanceTimersByTime(60_000);
    const second = await borrower.as.mutation(api.loans.request, { toolId, startDate: day(5), endDate: day(6) });
    await owner.as.mutation(api.loans.decline, { loanId: second });

    const decided = await owner.as.query(api.loans.recentlyDecided, {});
    expect(decided.map((d) => d.status)).toEqual(["declined", "approved"]);
    expect(decided[0].borrower?.firstName).toBe("Tom");
    expect(JSON.stringify(decided)).not.toContain("@lendloop.example");

    // The borrower owns no tools: nothing decided by them.
    expect(await borrower.as.query(api.loans.recentlyDecided, {})).toEqual([]);
  });

  test("ignores pending and cancelled requests", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t);
    expect(await owner.as.query(api.loans.recentlyDecided, {})).toEqual([]);
    await borrower.as.mutation(api.loans.cancel, { loanId });
    expect(await owner.as.query(api.loans.recentlyDecided, {})).toEqual([]);
  });
});

describe("lend counts and member history", () => {
  test("tools.get tells how often the lender lent, not their e-mail", async () => {
    const t = setup();
    const { owner, borrower, toolId, loanId } = await pendingLoan(t, day(0), day(1));
    await owner.as.mutation(api.loans.approve, { loanId });
    const item = await borrower.as.query(api.tools.get, { toolId });
    expect(item?.owner?.lentCount).toBe(1);
    expect(item?.owner?.neighbourhood).toBe("Linden Quarter");
    expect(item?.timesLent).toBe(1);
    expect(JSON.stringify(item)).not.toContain("@lendloop.example");
  });

  test("users.profile lists recently lent tools with the borrower's first name and counts per tool", async () => {
    const t = setup();
    const { owner, borrower, toolId, loanId } = await pendingLoan(t, day(0), day(1));
    await owner.as.mutation(api.loans.approve, { loanId });
    const declined = await borrower.as.mutation(api.loans.request, { toolId, startDate: day(4), endDate: day(5) });
    await owner.as.mutation(api.loans.decline, { loanId: declined });

    const profile = await borrower.as.query(api.users.profile, { userId: owner.id });
    expect(profile?.recentlyLent).toHaveLength(1);
    expect(profile?.recentlyLent[0].borrower.firstName).toBe("Tom");
    expect(profile?.tools[0].timesLent).toBe(1);
    expect(JSON.stringify(profile)).not.toContain("@lendloop.example");
  });

  test("loans.myListings counts loans per tool and keeps the description for editing", async () => {
    const t = setup();
    const { owner, loanId } = await pendingLoan(t, day(0), day(1));
    await owner.as.mutation(api.loans.approve, { loanId });
    const [tool] = await owner.as.query(api.loans.myListings, {});
    expect(tool.timesLent).toBe(1);
    expect(tool.description).toBe("18 V drill with two batteries.");
    expect(tool.loans[0].borrower?.accent).toBe("teal");
  });
});
