/**
 * Delivery of outbox rows to the n8n request-notification webhook.
 *
 * Every attempt is signed (HMAC-SHA256 over `${timestamp}.${rawBody}`). Non-2xx, network
 * errors and timeouts are retried with exponential backoff; every failure is recorded as an
 * automation event, and after the last attempt the row is `dead` and shows up in admin
 * "Automation health". Nothing fails silently.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { deliveryFailureKey, findEvent, notificationKey, upsertEvent } from "./lib/automation";
import { EVENT_ID_HEADER, SIGNATURE_HEADER, TIMESTAMP_HEADER, bodySigningInput, signatureHeader } from "./lib/hmac";

/** Wait before attempt 2, 3, 4, 5. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
export const DELIVERY_TIMEOUT_MS = 10_000;

/** Optional override (N8N_DELIVERY_TIMEOUT_MS), clamped to 1 to 30 seconds. */
function deliveryTimeoutMs(): number {
  const configured = Number(process.env.N8N_DELIVERY_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? Math.min(Math.max(configured, 1_000), 30_000) : DELIVERY_TIMEOUT_MS;
}

export const load = internalQuery({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => await ctx.db.get(outboxId),
});

async function post(url: string, body: string, headers: Record<string, string>): Promise<string | null> {
  const timeoutMs = deliveryTimeoutMs();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body,
      signal: controller.signal,
    });
    // The response body is never stored: it could contain anything.
    return response.ok ? null : `HTTP ${response.status}`;
  } catch (error) {
    return controller.signal.aborted ? `Timeout after ${timeoutMs / 1000} s` : `Network error: ${String((error as Error)?.name ?? "unknown")}`;
  } finally {
    clearTimeout(timer);
  }
}

export const deliver = internalAction({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    const row = await ctx.runQuery(internal.outbox.load, { outboxId });
    if (!row || row.status !== "pending") return;
    const attempt = row.attempts + 1;

    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_OUTBOUND_SECRET;
    let error: string | null;
    if (!url || !secret) {
      error = "Not configured: N8N_REQUEST_WEBHOOK_URL or LENDLOOP_OUTBOUND_SECRET missing";
    } else {
      const body = JSON.stringify(row.payload);
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = await signatureHeader(secret, bodySigningInput(timestamp, new TextEncoder().encode(body)));
      error = await post(url, body, {
        [TIMESTAMP_HEADER]: timestamp,
        [SIGNATURE_HEADER]: signature,
        [EVENT_ID_HEADER]: row.eventId,
      });
    }

    if (error === null) {
      await ctx.runMutation(internal.outbox.markDelivered, { outboxId, attempt });
    } else {
      await ctx.runMutation(internal.outbox.markFailed, { outboxId, attempt, error });
    }
  },
});

export const markDelivered = internalMutation({
  args: { outboxId: v.id("outbox"), attempt: v.number() },
  handler: async (ctx, { outboxId, attempt }) => {
    const row = await ctx.db.get(outboxId);
    if (!row || row.status !== "pending" || row.attempts !== attempt - 1) return;
    await ctx.db.patch(outboxId, {
      status: "delivered",
      attempts: attempt,
      deliveredAt: Date.now(),
      lastError: undefined,
      // Data minimisation: once n8n has the message, the stored copy drops the e-mail address.
      payload: { ...row.payload, recipient: { firstName: row.payload.recipient.firstName } },
    });
    const event = await findEvent(ctx, notificationKey(row.eventId));
    if (event && event.status === "retried") {
      await ctx.db.patch(event._id, { status: "queued", attempt, updatedAt: Date.now() });
    }
  },
});

export const markFailed = internalMutation({
  args: { outboxId: v.id("outbox"), attempt: v.number(), error: v.string() },
  handler: async (ctx, { outboxId, attempt, error }) => {
    const row = await ctx.db.get(outboxId);
    if (!row || row.status !== "pending" || row.attempts !== attempt - 1) return;
    const lastError = error.slice(0, 200);
    const isLast = attempt >= MAX_ATTEMPTS;
    const now = Date.now();

    await upsertEvent(ctx, {
      idempotencyKey: deliveryFailureKey(row.eventId, attempt),
      loanId: row.loanId,
      kind: "delivery_failed",
      status: isLast ? "failed" : "retried",
      attempt,
      detail: lastError,
    });
    await upsertEvent(ctx, {
      idempotencyKey: notificationKey(row.eventId),
      loanId: row.loanId,
      kind: "request_notification",
      status: isLast ? "failed" : "retried",
      attempt,
    });

    if (isLast) {
      await ctx.db.patch(outboxId, { status: "dead", attempts: attempt, lastError });
      return;
    }
    const delay = RETRY_DELAYS_MS[attempt - 1];
    await ctx.db.patch(outboxId, { attempts: attempt, lastError, nextAttemptAt: now + delay });
    await ctx.scheduler.runAfter(delay, internal.outbox.deliver, { outboxId });
  },
});
