/** Read models shared by queries. Each one returns only the fields its screen needs. */
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { daysBetween } from "./dates";
import { fileUrl } from "./files";
import { loanPhase } from "./loanPhase";

/** What any signed-in member may see about another member. Never the e-mail address. */
export type PublicMember = {
  _id: Id<"users">;
  firstName: string;
  avatarUrl: string | null;
  /** Tints the avatar background; one of five cool accents, not personal data. */
  accent: Doc<"users">["accent"];
  trustedLender: boolean;
};

export async function publicMember(ctx: QueryCtx, userOrId: Doc<"users"> | Id<"users">): Promise<PublicMember | null> {
  const user = typeof userOrId === "string" ? await ctx.db.get(userOrId) : userOrId;
  if (!user) return null;
  return {
    _id: user._id,
    firstName: user.firstName,
    avatarUrl: await fileUrl(ctx, user.avatarId),
    accent: user.accent,
    trustedLender: user.trustedLender,
  };
}

export type Availability =
  | { state: "available" }
  | { state: "requested"; pending: number }
  | { state: "on_loan"; backOn: string }
  | { state: "overdue"; backOn: string; daysOverdue: number };

/** Availability today. Upcoming bookings don't make a tool unavailable now. */
export async function availability(ctx: QueryCtx, toolId: Id<"tools">, today: string): Promise<Availability> {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
  for (const loan of approved) {
    const phase = loanPhase(loan, today);
    if (phase === "overdue") return { state: "overdue", backOn: loan.endDate, daysOverdue: daysBetween(loan.endDate, today) };
    if (phase === "active") return { state: "on_loan", backOn: loan.endDate };
  }
  const pending = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
    .take(20);
  return pending.length > 0 ? { state: "requested", pending: pending.length } : { state: "available" };
}

export async function toolSummary(ctx: QueryCtx, tool: Doc<"tools">) {
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    photoUrl: await fileUrl(ctx, tool.photoIds[0]),
    removed: tool.removedAt !== undefined,
  };
}

/** How often a tool was lent: approved (current or upcoming) plus returned loans. */
export async function timesLent(ctx: QueryCtx, toolId: Id<"tools">): Promise<number> {
  let count = 0;
  for (const status of ["approved", "returned"] as const) {
    count += (await ctx.db.query("loans").withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", status)).collect()).length;
  }
  return count;
}

/** How often a member lent something: approved plus returned loans as owner. */
export async function memberLentCount(ctx: QueryCtx, userId: Id<"users">): Promise<number> {
  let count = 0;
  for (const status of ["approved", "returned"] as const) {
    count += (await ctx.db.query("loans").withIndex("by_owner_status", (q) => q.eq("ownerId", userId).eq("status", status)).collect()).length;
  }
  return count;
}

/**
 * The handover of a loan as its owner and borrower see it. Callers must have checked that the
 * caller is one of the two; it is never part of lists for others, admin views or public pages.
 */
export function handoverView(loan: Doc<"loans">) {
  return loan.handover ? { spot: loan.handover.spot, note: loan.handover.note ?? null, time: loan.handover.time ?? null } : null;
}
