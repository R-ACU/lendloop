/**
 * Internal functions behind the signed n8n HTTP endpoints (see http.ts).
 * They run only after the signature was verified and are not callable by clients.
 */
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { logAudit } from "./lib/audit";
import { notificationKey, reminderKey, upsertEvent, workflowErrorKey } from "./lib/automation";
import { addDays, daysBetween, isIsoDate, todayIso } from "./lib/dates";

/** Approved loans whose end date is before today. Only the fields the reminder needs (the owner only by first name). */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayIso();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(500);
    const out = [];
    for (const loan of loans) {
      const [borrower, owner, tool] = await Promise.all([ctx.db.get(loan.borrowerId), ctx.db.get(loan.ownerId), ctx.db.get(loan.toolId)]);
      // Without an address there is nobody to remind; the loan still shows as overdue in the app.
      if (!borrower?.email || !tool) continue;
      out.push({
        loanId: loan._id,
        borrower: { firstName: borrower.firstName, email: borrower.email },
        owner: { firstName: owner?.firstName ?? "The owner" },
        tool: { name: tool.name },
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
      });
    }
    return out;
  },
});

type WriteResult = { ok: true; duplicate: boolean } | { ok: false; status: 400 | 404; error: string };

/** Idempotent per loan and day: key `reminder:${loanId}:${reminderDate}`. */
export const recordReminder = internalMutation({
  args: { loanId: v.string(), reminderDate: v.string(), status: v.union(v.literal("sent"), v.literal("failed")) },
  handler: async (ctx, { loanId, reminderDate, status }): Promise<WriteResult> => {
    const id = ctx.db.normalizeId("loans", loanId);
    const loan = id && (await ctx.db.get(id));
    if (!id || !loan) return { ok: false, status: 404, error: "unknown loan" };
    const today = todayIso();
    if (!isIsoDate(reminderDate) || reminderDate > addDays(today, 1) || reminderDate < addDays(today, -7)) {
      return { ok: false, status: 400, error: "reminderDate must be a recent ISO date" };
    }
    const result = await upsertEvent(ctx, {
      idempotencyKey: reminderKey(id, reminderDate),
      loanId: id,
      kind: "overdue_reminder",
      status,
      attempt: 1,
      detail: reminderDate,
    });
    return { ok: true, duplicate: !result.changed };
  },
});

/** Write-back from the notification workflow. Idempotent per outbox event: key `notify:${eventId}`. */
export const recordNotificationStatus = internalMutation({
  args: { eventId: v.string(), loanId: v.string(), status: v.union(v.literal("sent"), v.literal("failed")) },
  handler: async (ctx, { eventId, loanId, status }): Promise<WriteResult> => {
    const row = await ctx.db
      .query("outbox")
      .withIndex("by_event_id", (q) => q.eq("eventId", eventId))
      .unique();
    if (!row || row.loanId !== loanId) return { ok: false, status: 404, error: "unknown event" };
    const result = await upsertEvent(ctx, {
      idempotencyKey: notificationKey(eventId),
      loanId: row.loanId,
      kind: "request_notification",
      status,
      detail: row.type,
    });
    return { ok: true, duplicate: !result.changed };
  },
});

/** Error workflow report. One row per workflow execution, however often n8n retries the call. */
export const recordWorkflowError = internalMutation({
  args: { workflow: v.string(), execution: v.string(), node: v.string(), message: v.string(), reportId: v.optional(v.string()) },
  handler: async (ctx, { workflow, execution, node, message, reportId }): Promise<WriteResult> => {
    const detail = `${workflow.slice(0, 60)} / ${node.slice(0, 60)}: ${message.slice(0, 160)}`;
    const result = await upsertEvent(ctx, {
      idempotencyKey: workflowErrorKey(workflow.slice(0, 80), execution.slice(0, 80), reportId?.slice(0, 100)),
      kind: "workflow_error",
      status: "failed",
      attempt: 1,
      detail,
    });
    return { ok: true, duplicate: !result.created };
  },
});

/** Audit trail for rejected signatures. No body, no headers: only path and reason. */
export const logRejection = internalMutation({
  args: { path: v.string(), reason: v.string() },
  handler: async (ctx, { path, reason }) => {
    await logAudit(ctx, { action: "signature.rejected", targetId: path.slice(0, 80), detail: reason.slice(0, 60) });
  },
});
