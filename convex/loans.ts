import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { loanActivity } from "./lib/automation";
import { daysBetween, isIsoDate, rangesOverlap, todayIso } from "./lib/dates";
import { fail } from "./lib/errors";
import { fileUrl } from "./lib/files";
import { adminQuery, userMutation, userQuery } from "./lib/functions";
import { loanPhase } from "./lib/loanPhase";
import { enqueueLoanEvent } from "./lib/outbox";
import { rateLimit } from "./lib/rateLimits";
import { LIMITS, vHandover, vLoanStatus, type Handover } from "./lib/validators";
import { handoverView, publicMember, timesLent, toolSummary } from "./lib/views";

/** Validates a requested range: real ISO dates, not in the past, end >= start, at most 30 days. */
function validateRange(startDate: string, endDate: string, today: string) {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) fail("INVALID", "Dates must be valid calendar days (YYYY-MM-DD).");
  if (startDate < today) fail("INVALID", "The start date is in the past.");
  if (endDate < startDate) fail("INVALID", "The end date is before the start date.");
  if (daysBetween(startDate, endDate) + 1 > LIMITS.maxLoanDays) {
    fail("INVALID", `A loan can last at most ${LIMITS.maxLoanDays} days.`);
  }
}

async function approvedLoans(ctx: MutationCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
}

/**
 * Loads a loan the caller is part of. Loans of other people answer "not found",
 * so their existence does not leak.
 */
async function involvedLoan(ctx: MutationCtx, loanId: Id<"loans">, userId: Id<"users">): Promise<Doc<"loans">> {
  const loan = await ctx.db.get(loanId);
  if (!loan || (loan.ownerId !== userId && loan.borrowerId !== userId)) fail("NOT_FOUND", "Request not found.");
  return loan;
}

function requireStatus(loan: Doc<"loans">, status: Doc<"loans">["status"]) {
  if (loan.status !== status) fail("CONFLICT", `This request is ${loan.status}, not ${status}.`);
}

/** A loan that ends (returned, declined, cancelled) loses its handover: the note and time are deleted. */
const ENDED = new Set<Doc<"loans">["status"]>(["returned", "declined", "cancelled"]);

async function setStatus(ctx: MutationCtx, loan: Doc<"loans">, patch: Partial<Doc<"loans">>) {
  const full = patch.status && ENDED.has(patch.status) ? { ...patch, handover: undefined } : patch;
  await ctx.db.patch(loan._id, full);
  return { ...loan, ...full } as Doc<"loans">;
}

/**
 * Validates the handover the owner writes when approving: a free-text note on where and how the
 * borrower finds them (required, trimmed, 1 to 140 characters), plus an optional time window.
 */
function cleanHandover(handover: Handover): Handover {
  const note = handover.note.trim();
  const time = handover.time?.trim() || undefined;
  if (!note) fail("INVALID", "Say where you hand it over.");
  if (note.length > LIMITS.handoverNote.max) fail("INVALID", `The note can be at most ${LIMITS.handoverNote.max} characters.`);
  if (time && time.length > LIMITS.handoverTime.max) fail("INVALID", `The time can be at most ${LIMITS.handoverTime.max} characters.`);
  return { note, time };
}


/** Request to borrow a tool. A request is a loan in status `pending`; the owner gets notified. */
export const request = userMutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { toolId, startDate, endDate, note }) => {
    const { ok } = await rateLimit(ctx, { name: "borrowRequest", key: ctx.user._id });
    if (!ok) fail("RATE_LIMITED", "Too many requests. Try again in an hour.");

    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt !== undefined) fail("NOT_FOUND", "Tool not found.");
    if (tool.ownerId === ctx.user._id) fail("FORBIDDEN", "You can't borrow your own tool.");

    const today = todayIso();
    validateRange(startDate, endDate, today);
    const cleanNote = note?.trim();
    if (cleanNote && cleanNote.length > LIMITS.note.max) fail("INVALID", `Note can be at most ${LIMITS.note.max} characters.`);

    for (const loan of await approvedLoans(ctx, toolId)) {
      if (rangesOverlap(startDate, endDate, loan.startDate, loan.endDate)) {
        fail("CONFLICT", "The tool is already booked for some of these days.");
      }
    }
    const mine = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", ctx.user._id)).collect();
    if (mine.some((l) => l.toolId === toolId && l.status === "pending" && rangesOverlap(startDate, endDate, l.startDate, l.endDate))) {
      fail("CONFLICT", "You already asked for these days.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: ctx.user._id,
      startDate,
      endDate,
      note: cleanNote || undefined,
      status: "pending",
      requestedAt: Date.now(),
    });
    await enqueueLoanEvent(ctx, (await ctx.db.get(loanId))!, "loan.requested", tool.ownerId);
    return loanId;
  },
});

/**
 * Owner approves a pending request. No two approved loans of one tool may overlap; other
 * pending requests for overlapping days are declined automatically (and notified).
 */
export const approve = userMutation({
  args: { loanId: v.id("loans"), handover: v.optional(vHandover) },
  handler: async (ctx, { loanId, handover }) => {
    const loan = await involvedLoan(ctx, loanId, ctx.user._id);
    if (loan.ownerId !== ctx.user._id) fail("FORBIDDEN", "Only the owner can approve.");
    requireStatus(loan, "pending");
    const today = todayIso();
    if (loan.endDate < today) fail("CONFLICT", "This request has expired.");
    const tool = await ctx.db.get(loan.toolId);
    if (!tool || tool.removedAt !== undefined) fail("CONFLICT", "This tool is no longer listed.");

    for (const other of await approvedLoans(ctx, loan.toolId)) {
      if (rangesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate)) {
        fail("CONFLICT", "These days overlap another approved loan.");
      }
    }
    const now = Date.now();
    const approved = await setStatus(ctx, loan, {
      status: "approved",
      decidedAt: now,
      ...(handover ? { handover: cleanHandover(handover) } : {}),
    });
    await enqueueLoanEvent(ctx, approved, "loan.approved", loan.borrowerId);

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", loan.toolId).eq("status", "pending"))
      .collect();
    for (const other of pending) {
      if (rangesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate)) {
        const declined = await setStatus(ctx, other, { status: "declined", decidedAt: now });
        await enqueueLoanEvent(ctx, declined, "loan.declined", other.borrowerId);
      }
    }
  },
});

export const decline = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await involvedLoan(ctx, loanId, ctx.user._id);
    if (loan.ownerId !== ctx.user._id) fail("FORBIDDEN", "Only the owner can decline.");
    requireStatus(loan, "pending");
    const declined = await setStatus(ctx, loan, { status: "declined", decidedAt: Date.now() });
    await enqueueLoanEvent(ctx, declined, "loan.declined", loan.borrowerId);
  },
});

/** Borrower withdraws their own pending request. */
export const cancel = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await involvedLoan(ctx, loanId, ctx.user._id);
    if (loan.borrowerId !== ctx.user._id) fail("FORBIDDEN", "Only the borrower can cancel a request.");
    requireStatus(loan, "pending");
    const cancelled = await setStatus(ctx, loan, { status: "cancelled", decidedAt: Date.now() });
    await enqueueLoanEvent(ctx, cancelled, "loan.cancelled", loan.ownerId);
  },
});

/** Owner confirms the tool is back. */
export const markReturned = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await involvedLoan(ctx, loanId, ctx.user._id);
    if (loan.ownerId !== ctx.user._id) fail("FORBIDDEN", "Only the owner can mark a loan as returned.");
    requireStatus(loan, "approved");
    const returned = await setStatus(ctx, loan, { status: "returned", returnedAt: Date.now() });
    await enqueueLoanEvent(ctx, returned, "loan.returned", loan.borrowerId);
  },
});

/** One loan, for the owner, the borrower or an admin only. */
export const get = userQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const involved = loan.ownerId === ctx.user._id || loan.borrowerId === ctx.user._id;
    if (!involved && ctx.user.role !== "admin") return null;
    const tool = await ctx.db.get(loan.toolId);
    return {
      _id: loan._id,
      status: loan.status,
      phase: loanPhase(loan, todayIso()),
      startDate: loan.startDate,
      endDate: loan.endDate,
      note: loan.note ?? null,
      requestedAt: loan.requestedAt,
      decidedAt: loan.decidedAt ?? null,
      returnedAt: loan.returnedAt ?? null,
      tool: tool && (await toolSummary(ctx, tool)),
      owner: await publicMember(ctx, loan.ownerId),
      borrower: await publicMember(ctx, loan.borrowerId),
      role: loan.ownerId === ctx.user._id ? ("owner" as const) : involved ? ("borrower" as const) : ("admin" as const),
      // Only the two people of the loan see where it changes hands; an admin sees only that there is one.
      handover: involved ? handoverView(loan) : null,
      hasHandover: loan.handover !== undefined,
      activity: await loanActivity(ctx, loan._id, 10),
    };
  },
});

/** "My requests": everything the caller asked to borrow, newest first. */
export const myRequests = userQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayIso();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", ctx.user._id))
      .order("desc")
      .take(100);
    return await Promise.all(
      loans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        return {
          _id: loan._id,
          status: loan.status,
          phase: loanPhase(loan, today),
          startDate: loan.startDate,
          endDate: loan.endDate,
          note: loan.note ?? null,
          requestedAt: loan.requestedAt,
          decidedAt: loan.decidedAt ?? null,
          returnedAt: loan.returnedAt ?? null,
          tool: tool && (await toolSummary(ctx, tool)),
          owner: await publicMember(ctx, loan.ownerId),
          handover: handoverView(loan),
          activity: await loanActivity(ctx, loan._id),
        };
      }),
    );
  },
});

/** "Incoming": pending requests on the caller's tools, oldest first, with a conflict hint. */
export const incoming = userQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayIso();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.user._id).eq("status", "pending"))
      .collect();
    return await Promise.all(
      loans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const approved = await ctx.db
          .query("loans")
          .withIndex("by_tool_status", (q) => q.eq("toolId", loan.toolId).eq("status", "approved"))
          .collect();
        return {
          _id: loan._id,
          startDate: loan.startDate,
          endDate: loan.endDate,
          note: loan.note ?? null,
          requestedAt: loan.requestedAt,
          tool: tool && (await toolSummary(ctx, tool)),
          borrower: await publicMember(ctx, loan.borrowerId),
          conflict: approved.some((other) => rangesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate)),
          expired: loan.endDate < today,
        };
      }),
    );
  },
});

/** "My listings": own tools with current and upcoming loans, pending count and automation activity. */
export const myListings = userQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayIso();
    const tools = (
      await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id)).order("desc").collect()
    ).filter((tool) => tool.removedAt === undefined);
    return await Promise.all(
      tools.map(async (tool) => {
        const approved = await ctx.db
          .query("loans")
          .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "approved"))
          .collect();
        const pending = await ctx.db
          .query("loans")
          .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
          .collect();
        const loans = await Promise.all(
          approved
            .sort((a, b) => a.startDate.localeCompare(b.startDate))
            .map(async (loan) => ({
              _id: loan._id,
              phase: loanPhase(loan, today),
              startDate: loan.startDate,
              endDate: loan.endDate,
              daysOverdue: loan.endDate < today ? daysBetween(loan.endDate, today) : 0,
              borrower: await publicMember(ctx, loan.borrowerId),
              handover: handoverView(loan),
              activity: await loanActivity(ctx, loan._id, 6),
            })),
        );
        return {
          ...(await toolSummary(ctx, tool)),
          description: tool.description,
          pendingCount: pending.length,
          timesLent: await timesLent(ctx, tool._id),
          loans,
        };
      }),
    );
  },
});

/** Admin: every loan, newest first, optionally filtered by status. */
export const allLoans = adminQuery({
  args: { status: v.optional(vLoanStatus) },
  handler: async (ctx, { status }) => {
    const today = todayIso();
    const loans = status
      ? (await ctx.db.query("loans").order("desc").take(500)).filter((loan) => loan.status === status)
      : await ctx.db.query("loans").order("desc").take(500);
    return await Promise.all(
      loans.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        return {
          _id: loan._id,
          status: loan.status,
          phase: loanPhase(loan, today),
          startDate: loan.startDate,
          endDate: loan.endDate,
          requestedAt: loan.requestedAt,
          tool: tool && { _id: tool._id, name: tool.name, removed: tool.removedAt !== undefined, photoUrl: await fileUrl(ctx, tool.photoIds[0]) },
          owner: await publicMember(ctx, loan.ownerId),
          borrower: await publicMember(ctx, loan.borrowerId),
          hasHandover: loan.handover !== undefined,
          activity: await loanActivity(ctx, loan._id, 1),
        };
      }),
    );
  },
});


/**
 * "Decided" on Incoming: the caller's latest decisions on requests for their own tools
 * (approved or declined, also when the loan has ended since), newest first.
 */
export const recentlyDecided = userQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayIso();
    const decided = [];
    for (const status of ["approved", "declined", "returned"] as const) {
      decided.push(
        ...(await ctx.db
          .query("loans")
          .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.user._id).eq("status", status))
          .order("desc")
          .take(20)),
      );
    }
    const latest = decided
      .filter((loan) => loan.decidedAt !== undefined)
      .sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0))
      .slice(0, 8);
    return await Promise.all(
      latest.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        return {
          _id: loan._id,
          status: loan.status === "declined" ? ("declined" as const) : ("approved" as const),
          phase: loanPhase(loan, today),
          decidedAt: loan.decidedAt!,
          startDate: loan.startDate,
          endDate: loan.endDate,
          tool: tool && (await toolSummary(ctx, tool)),
          borrower: await publicMember(ctx, loan.borrowerId),
        };
      }),
    );
  },
});

/**
 * "Around you": what happened lately in the neighbourhood, for signed-in members only.
 * First names and photos only, like everywhere else; no dates of other people's loans.
 */
export const recentActivity = userQuery({
  args: {},
  handler: async (ctx) => {
    type Entry = { kind: "lent" | "returned" | "listed" | "joined"; at: number; toolId: Id<"tools"> | null; actorId: Id<"users">; otherId: Id<"users"> | null };
    const entries: Entry[] = [];
    for (const loan of await ctx.db.query("loans").order("desc").take(80)) {
      if ((loan.status === "approved" || loan.status === "returned") && loan.decidedAt !== undefined) {
        entries.push({ kind: "lent", at: loan.decidedAt, toolId: loan.toolId, actorId: loan.ownerId, otherId: loan.borrowerId });
      }
      if (loan.status === "returned" && loan.returnedAt !== undefined) {
        entries.push({ kind: "returned", at: loan.returnedAt, toolId: loan.toolId, actorId: loan.borrowerId, otherId: loan.ownerId });
      }
    }
    for (const tool of await ctx.db.query("tools").order("desc").take(20)) {
      entries.push({ kind: "listed", at: tool.listedAt ?? tool._creationTime, toolId: tool._id, actorId: tool.ownerId, otherId: null });
    }
    // New neighbours, once they finished the first-run flow (first name and photo only, as above).
    for (const user of await ctx.db.query("users").order("desc").take(50)) {
      if (user.onboardedAt !== undefined) entries.push({ kind: "joined", at: user.onboardedAt, toolId: null, actorId: user._id, otherId: null });
    }
    entries.sort((a, b) => b.at - a.at);

    const out = [];
    for (const entry of entries) {
      if (out.length >= 6) break;
      const tool = entry.toolId ? await ctx.db.get(entry.toolId) : null;
      if (entry.toolId && (!tool || tool.removedAt !== undefined)) continue;
      const actor = await publicMember(ctx, entry.actorId);
      const other = entry.otherId ? await publicMember(ctx, entry.otherId) : null;
      if (!actor || (entry.otherId && !other)) continue;
      out.push({
        key: `${entry.kind}:${entry.toolId ?? entry.actorId}:${entry.at}`,
        kind: entry.kind,
        at: entry.at,
        actor,
        other,
        isMe: { actor: entry.actorId === ctx.user._id, other: entry.otherId === ctx.user._id },
        tool: tool && (await toolSummary(ctx, tool)),
      });
    }
    return out;
  },
});
