import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { AutomationKind, AutomationStatus } from "./validators";

export const notificationKey = (eventId: string) => `notify:${eventId}`;
export const reminderKey = (loanId: string, reminderDate: string) => `reminder:${loanId}:${reminderDate}`;
export const deliveryFailureKey = (eventId: string, attempt: number) => `delivery:${eventId}:${attempt}`;
export const workflowErrorKey = (workflow: string, execution: string, reportId?: string) =>
  reportId ? `wferr:${workflow}:${execution}:${reportId}` : `wferr:${workflow}:${execution}`;

export async function findEvent(ctx: QueryCtx, idempotencyKey: string) {
  return await ctx.db
    .query("automationEvents")
    .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", idempotencyKey))
    .unique();
}

/**
 * Idempotent write keyed by `idempotencyKey`: a retry with the same key never creates a second row.
 * An existing row only changes when the status really changes (e.g. failed -> sent on a later retry).
 */
export async function upsertEvent(
  ctx: MutationCtx,
  event: {
    idempotencyKey: string;
    loanId?: Id<"loans">;
    kind: AutomationKind;
    status: AutomationStatus;
    attempt?: number;
    detail?: string;
  },
): Promise<{ id: Id<"automationEvents">; created: boolean; changed: boolean }> {
  const now = Date.now();
  const existing = await findEvent(ctx, event.idempotencyKey);
  if (existing) {
    const attempt = event.attempt ?? existing.attempt;
    if (existing.status === event.status && existing.attempt === attempt) {
      return { id: existing._id, created: false, changed: false };
    }
    await ctx.db.patch(existing._id, { status: event.status, attempt, updatedAt: now });
    return { id: existing._id, created: false, changed: true };
  }
  const id = await ctx.db.insert("automationEvents", {
    idempotencyKey: event.idempotencyKey,
    loanId: event.loanId,
    kind: event.kind,
    status: event.status,
    attempt: event.attempt ?? 0,
    detail: event.detail?.slice(0, 300),
    createdAt: now,
  });
  return { id, created: true, changed: true };
}

export type Activity = { kind: AutomationKind; status: AutomationStatus; at: number; attempt: number };

export function toActivity(event: Doc<"automationEvents">): Activity {
  return { kind: event.kind, status: event.status, at: event.updatedAt ?? event.createdAt, attempt: event.attempt };
}

/** Latest automation events of a loan, newest first. Powers "Reminder sent 2 days ago". */
export async function loanActivity(ctx: QueryCtx, loanId: Id<"loans">, limit = 3): Promise<Activity[]> {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .order("desc")
    .take(limit);
  return events.map(toActivity);
}
