import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { notificationKey } from "./automation";
import type { LoanEventType, OutboxPayload } from "./validators";

/**
 * Transactional outbox: called inside the same mutation that changes the loan, so the
 * status change and the notification either both happen or neither does.
 * The payload carries only what the message needs.
 */
export async function enqueueLoanEvent(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  type: LoanEventType,
  recipientId: Id<"users">,
): Promise<Id<"outbox">> {
  const [recipient, tool] = await Promise.all([ctx.db.get(recipientId), ctx.db.get(loan.toolId)]);
  const eventId = crypto.randomUUID();
  const now = Date.now();
  const payload: OutboxPayload = {
    eventId,
    type,
    loanId: loan._id,
    recipient: { firstName: recipient?.firstName ?? "Neighbour", email: recipient?.email },
    tool: { name: tool?.name ?? "Tool" },
    dates: { start: loan.startDate, end: loan.endDate },
  };
  const outboxId = await ctx.db.insert("outbox", {
    eventId,
    loanId: loan._id,
    type,
    payload,
    attempts: 0,
    nextAttemptAt: now,
    status: "pending",
  });
  await ctx.db.insert("automationEvents", {
    loanId: loan._id,
    kind: "request_notification",
    status: "queued",
    idempotencyKey: notificationKey(eventId),
    attempt: 0,
    createdAt: now,
    detail: type,
  });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId });
  return outboxId;
}
