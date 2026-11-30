import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { rateLimitTables } from "convex-helpers/server/rateLimit";
import {
  vAccent,
  vArea,
  vAutomationKind,
  vAutomationStatus,
  vCategory,
  vCondition,
  vHandover,
  vLoanEventType,
  vLoanStatus,
  vOutboxPayload,
  vOutboxStatus,
  vRole,
} from "./lib/validators";

export default defineSchema({
  ...rateLimitTables,

  users: defineTable({
    /** From the verified Clerk identity (`issuer|subject`). Seed neighbours use `seed|<name>`. */
    tokenIdentifier: v.string(),
    firstName: v.string(),
    /** Only used for notifications. Never returned to other users. */
    email: v.optional(v.string()),
    /** Only settable by the internal mutation `admin:grantAdmin`. */
    role: vRole,
    trustedLender: v.boolean(),
    bio: v.optional(v.string()),
    avatarId: v.optional(v.id("_storage")),
    coverId: v.optional(v.id("_storage")),
    accent: vAccent,
    neighbourhood: v.string(),
    /** Optional coarse block inside the neighbourhood (enum, see AREAS). Never an address. */
    area: v.optional(vArea),
    /** Set by users.completeOnboarding. Without it the app shows the onboarding again next session. */
    onboardedAt: v.optional(v.number()),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: vCategory,
    condition: vCondition,
    description: v.string(),
    photoIds: v.array(v.id("_storage")),
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
    /** When it was listed; only the seed sets it (its tools were listed weeks ago). Else `_creationTime`. */
    listedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  /** A borrow request is a loan in status `pending`. Dates are ISO `YYYY-MM-DD` (UTC). */
  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
    status: vLoanStatus,
    requestedAt: v.number(),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    /**
     * Where the tool changes hands. Set only by the owner in loans.approve, read only by owner
     * and borrower, deleted when the loan is returned, declined or cancelled.
     */
    handover: v.optional(vHandover),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_owner_status", ["ownerId", "status"])
    .index("by_status_end", ["status", "endDate"]),

  /** What the automation did per loan; powers "Reminder sent 2 days ago". No PII in `detail`. */
  automationEvents: defineTable({
    loanId: v.optional(v.id("loans")),
    kind: vAutomationKind,
    status: vAutomationStatus,
    idempotencyKey: v.string(),
    attempt: v.number(),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
    detail: v.optional(v.string()),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_loan", ["loanId", "createdAt"])
    .index("by_kind", ["kind", "createdAt"]),

  /** Outgoing webhook deliveries Convex -> n8n (transactional outbox). */
  outbox: defineTable({
    eventId: v.string(),
    loanId: v.id("loans"),
    type: vLoanEventType,
    payload: vOutboxPayload,
    attempts: v.number(),
    nextAttemptAt: v.number(),
    status: vOutboxStatus,
    lastError: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_event_id", ["eventId"])
    .index("by_status", ["status", "nextAttemptAt"])
    .index("by_loan", ["loanId"]),

  /** Who uploaded an attached file and where it is used. Stops attaching someone else's upload. */
  files: defineTable({
    storageId: v.id("_storage"),
    ownerId: v.id("users"),
    usage: v.string(),
  }).index("by_storage", ["storageId"]),

  /**
   * Photos uploaded once by `npm run seed` (key like `items/cordless-drill`). The nightly demo
   * reset (seed:nightly) reseeds with them, so they are never deleted while listed here.
   */
  seedPhotos: defineTable({
    key: v.string(),
    storageId: v.id("_storage"),
  }).index("by_storage", ["storageId"]),

  /** Admin and security relevant actions. */
  auditLog: defineTable({
    actorId: v.optional(v.id("users")),
    action: v.string(),
    targetId: v.string(),
    at: v.number(),
    detail: v.optional(v.string()),
  })
    .index("by_at", ["at"])
    .index("by_action", ["action", "at"]),
});
