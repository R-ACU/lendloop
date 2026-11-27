/**
 * Signed endpoints for n8n (n8n -> Convex). Every request must carry
 * X-LendLoop-Timestamp and X-LendLoop-Signature (`v1=<hex HMAC-SHA256>`) made with
 * LENDLOOP_INBOUND_SECRET over `${timestamp}.${rawBody}` (GET: `${timestamp}.GET ${path}`).
 * Older than 5 minutes or a mismatch: 401, and the rejection lands in the audit log.
 */
import { httpRouter } from "convex/server";
import { z } from "zod";
import { internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  bodySigningInput,
  getSigningInput,
  verifySignature,
} from "./lib/hmac";

const MAX_BODY_BYTES = 16 * 1024;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function reject(ctx: ActionCtx, path: string, reason: string) {
  await ctx.runMutation(internal.n8n.logRejection, { path, reason });
  return json(401, { error: "invalid signature" });
}

/** Reads the raw body, verifies the signature over exactly those bytes, then parses it. */
async function verifiedBody<T>(
  ctx: ActionCtx,
  request: Request,
  path: string,
  schema: z.ZodType<T>,
): Promise<{ data: T } | { response: Response }> {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_BODY_BYTES) return { response: json(413, { error: "body too large" }) };
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length > MAX_BODY_BYTES) return { response: json(413, { error: "body too large" }) };

  const result = await verifySignature({
    secret: process.env.LENDLOOP_INBOUND_SECRET,
    timestamp: request.headers.get(TIMESTAMP_HEADER),
    signature: request.headers.get(SIGNATURE_HEADER),
    input: (timestamp) => bodySigningInput(timestamp, raw),
  });
  if (!result.ok) return { response: await reject(ctx, path, result.reason) };

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return { response: json(400, { error: "body must be JSON" }) };
  }
  const data = schema.safeParse(parsed);
  if (!data.success) return { response: json(400, { error: "invalid body", issues: data.error.issues.map((i) => i.path.join(".")) }) };
  return { data: data.data };
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const deliveryStatus = z.enum(["sent", "failed"]);

const reminderStatusBody = z.object({
  loanId: z.string().min(1).max(64),
  reminderDate: isoDate,
  status: deliveryStatus,
});
const notificationStatusBody = z.object({
  eventId: z.string().uuid(),
  loanId: z.string().min(1).max(64),
  status: deliveryStatus,
});
const workflowErrorBody = z.object({
  workflow: z.string().min(1).max(200),
  execution: z.string().min(1).max(100),
  node: z.string().max(200).default("unknown"),
  message: z.string().max(2000).default(""),
  reportId: z.string().min(1).max(100).optional(),
});

type WriteResult = { ok: true; duplicate: boolean } | { ok: false; status: 400 | 404; error: string };
const writeResponse = (result: WriteResult) =>
  result.ok ? json(200, { ok: true, duplicate: result.duplicate }) : json(result.status, { error: result.error });

const http = httpRouter();

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const path = "/n8n/overdue-loans";
    const result = await verifySignature({
      secret: process.env.LENDLOOP_INBOUND_SECRET,
      timestamp: request.headers.get(TIMESTAMP_HEADER),
      signature: request.headers.get(SIGNATURE_HEADER),
      input: (timestamp) => getSigningInput(timestamp, "GET", path),
    });
    if (!result.ok) return await reject(ctx, path, result.reason);
    const loans = await ctx.runQuery(internal.n8n.overdueLoans, {});
    return json(200, loans);
  }),
});

http.route({
  path: "/n8n/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await verifiedBody(ctx, request, "/n8n/reminder-status", reminderStatusBody);
    if ("response" in body) return body.response;
    return writeResponse(await ctx.runMutation(internal.n8n.recordReminder, body.data));
  }),
});

http.route({
  path: "/n8n/notification-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await verifiedBody(ctx, request, "/n8n/notification-status", notificationStatusBody);
    if ("response" in body) return body.response;
    return writeResponse(await ctx.runMutation(internal.n8n.recordNotificationStatus, body.data));
  }),
});

http.route({
  path: "/n8n/workflow-error",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await verifiedBody(ctx, request, "/n8n/workflow-error", workflowErrorBody);
    if ("response" in body) return body.response;
    return writeResponse(await ctx.runMutation(internal.n8n.recordWorkflowError, body.data));
  }),
});

export default http;
