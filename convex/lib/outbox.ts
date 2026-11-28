import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { notificationKey } from "./automation";
import { publicSpotLabel, type LoanEventType, type OutboxPayload } from "./validators";

/**
 * Transactional outbox: called inside the same mutation that changes the loan, so the
 * status change and the notification either both happen or neither does.
 * The payload carries only what the message needs: the recipient's first name and address, the
 * other person's first name (the borrower for the owner, the owner for the borrower), tool name,
 * dates and, on approvals at a public spot, the spot's name.
 */
export async function enqueueLoanEvent(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  type: LoanEventType,
  recipientId: Id<"users">,
): Promise<Id<"outbox"> | null> {
  const counterpartId = recipientId === loan.ownerId ? loan.borrowerId : loan.ownerId;
  const [recipient, counterpart, tool] = await Promise.all([ctx.db.get(recipientId), ctx.db.get(counterpartId), ctx.db.get(loan.toolId)]);
  const eventId = crypto.randomUUID();
  const now = Date.now();
  if (!recipient?.email) {
    // Nobody to notify: record it as failed right away instead of retrying a delivery
    // n8n would reject. Visible on the loan and in automation health, never silent.
    await ctx.db.insert("automationEvents", {
      loanId: loan._id,
      kind: "request_notification",
      status: "failed",
      idempotencyKey: notificationKey(eventId),
      attempt: 0,
      createdAt: now,
      detail: `${type}: no contact address`,
    });
    return null;
  }
  const payload: OutboxPayload = {
    eventId,
    type,
    loanId: loan._id,
    recipient: { firstName: recipient.firstName, email: recipient.email },
    counterpart: { firstName: counterpart?.firstName ?? "A neighbour" },
    tool: { name: tool?.name ?? "Tool" },
    dates: { start: loan.startDate, end: loan.endDate },
  };
  // The approval message may name a public pickup spot. "At my place" and every note stay in Convex.
  const spot = type === "loan.approved" && loan.handover ? publicSpotLabel(loan.handover.spot) : null;
  if (spot) payload.handover = { spot };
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
