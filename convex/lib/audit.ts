import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type AuditAction =
  | "tool.removed"
  | "user.trusted_set"
  | "user.trusted_unset"
  | "user.role_granted"
  | "user.role_revoked"
  | "outbox.retried"
  | "signature.rejected";

export async function logAudit(
  ctx: MutationCtx,
  entry: { actorId?: Id<"users">; action: AuditAction; targetId: string; detail?: string },
) {
  await ctx.db.insert("auditLog", {
    actorId: entry.actorId,
    action: entry.action,
    targetId: entry.targetId,
    detail: entry.detail?.slice(0, 200),
    at: Date.now(),
  });
}
