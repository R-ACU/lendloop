import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { logAudit } from "./lib/audit";
import { toActivity } from "./lib/automation";
import { fail } from "./lib/errors";
import { fileUrl } from "./lib/files";
import { adminMutation, adminQuery } from "./lib/functions";

/** Admin: set or unset the "Trusted Lender" badge. Audited. */
export const setTrustedLender = adminMutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const member = await ctx.db.get(userId);
    if (!member) fail("NOT_FOUND", "Member not found.");
    if (member.trustedLender === trusted) return;
    await ctx.db.patch(userId, { trustedLender: trusted });
    await logAudit(ctx, {
      actorId: ctx.user._id,
      action: trusted ? "user.trusted_set" : "user.trusted_unset",
      targetId: userId,
    });
  },
});

/**
 * Role changes are internal only: there is no public function that writes `role`.
 * Run from the CLI on the deployment: `npx convex run admin:grantAdmin '{"email":"you@example.com"}'`.
 */
export const grantAdmin = internalMutation({
  args: { email: v.optional(v.string()), userId: v.optional(v.id("users")) },
  handler: async (ctx, { email, userId }) => {
    let member: Doc<"users"> | null = null;
    if (userId) member = await ctx.db.get(userId);
    else if (email) {
      member = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", email.trim()))
        .first();
    }
    if (!member) fail("NOT_FOUND", "No member with that e-mail or id. Sign in once first.");
    if (member.role === "admin") return { userId: member._id, changed: false };
    await ctx.db.patch(member._id, { role: "admin" });
    await logAudit(ctx, { action: "user.role_granted", targetId: member._id, detail: "via CLI" });
    return { userId: member._id, changed: true };
  },
});

export const revokeAdmin = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const member = await ctx.db.get(userId);
    if (!member) fail("NOT_FOUND", "Member not found.");
    if (member.role !== "admin") return { changed: false };
    await ctx.db.patch(userId, { role: "user" });
    await logAudit(ctx, { action: "user.role_revoked", targetId: userId, detail: "via CLI" });
    return { changed: true };
  },
});

/** Admin: members for the trusted toggle. No e-mail addresses. */
export const members = adminQuery({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").take(500);
    return await Promise.all(
      users.map(async (user) => {
        const tools = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", user._id)).collect();
        return {
          _id: user._id,
          firstName: user.firstName,
          avatarUrl: await fileUrl(ctx, user.avatarId),
          role: user.role,
          trustedLender: user.trustedLender,
          toolCount: tools.filter((tool) => tool.removedAt === undefined).length,
          memberSince: Math.min(user._creationTime, user.onboardedAt ?? Infinity),
        };
      }),
    );
  },
});

/** Admin "Automation health": outbox state, dead deliveries, failures, workflow errors, rejected signatures. */
export const automationHealth = adminQuery({
  args: {},
  handler: async (ctx) => {
    const count = async (status: "pending" | "delivered" | "dead") =>
      (await ctx.db.query("outbox").withIndex("by_status", (q) => q.eq("status", status)).take(1000)).length;
    const dead = await ctx.db
      .query("outbox")
      .withIndex("by_status", (q) => q.eq("status", "dead"))
      .order("desc")
      .take(20);
    const latest = async (kind: Doc<"automationEvents">["kind"], take = 10) =>
      await ctx.db
        .query("automationEvents")
        .withIndex("by_kind", (q) => q.eq("kind", kind))
        .order("desc")
        .take(take);
    const failures = await latest("delivery_failed");
    const workflowErrors = await latest("workflow_error");
    const reminders = await latest("overdue_reminder", 50);
    const rejections = await ctx.db
      .query("auditLog")
      .withIndex("by_action", (q) => q.eq("action", "signature.rejected"))
      .order("desc")
      .take(10);
    const weekAgo = Date.now() - 7 * 86_400_000;

    return {
      outbox: { pending: await count("pending"), delivered: await count("delivered"), dead: await count("dead") },
      dead: dead.map((row) => ({
        _id: row._id,
        eventId: row.eventId,
        type: row.type,
        loanId: row.loanId,
        attempts: row.attempts,
        lastError: row.lastError ?? null,
        at: row._creationTime,
      })),
      deliveryFailures: failures.map((e) => ({ ...toActivity(e), loanId: e.loanId ?? null, detail: e.detail ?? null })),
      workflowErrors: workflowErrors.map((e) => ({ _id: e._id, at: e.createdAt, detail: e.detail ?? null })),
      reminders: {
        lastAt: reminders[0]?.createdAt ?? null,
        sentLast7Days: reminders.filter((e) => e.status === "sent" && e.createdAt >= weekAgo).length,
        failedLast7Days: reminders.filter((e) => e.status === "failed" && e.createdAt >= weekAgo).length,
      },
      signatureRejections: rejections.map((r) => ({ _id: r._id, at: r.at, path: r.targetId, reason: r.detail ?? null })),
    };
  },
});

/** Admin: recent audit log entries. */
export const auditLog = adminQuery({
  args: {},
  handler: async (ctx) => {
    const entries = await ctx.db.query("auditLog").withIndex("by_at").order("desc").take(50);
    return await Promise.all(
      entries.map(async (entry) => ({
        _id: entry._id,
        at: entry.at,
        action: entry.action,
        targetId: entry.targetId,
        detail: entry.detail ?? null,
        actor: entry.actorId ? ((await ctx.db.get(entry.actorId))?.firstName ?? null) : null,
      })),
    );
  },
});

/** Admin: put a dead delivery back into the outbox for a fresh round of attempts. Audited. */
export const retryDelivery = adminMutation({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    const row = await ctx.db.get(outboxId);
    if (!row) fail("NOT_FOUND", "Delivery not found.");
    if (row.status !== "dead") fail("CONFLICT", "Only dead deliveries can be retried.");
    await ctx.db.patch(outboxId, { status: "pending", attempts: 0, nextAttemptAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId });
    await logAudit(ctx, { actorId: ctx.user._id, action: "outbox.retried", targetId: outboxId });
  },
});
