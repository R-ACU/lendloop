import { v, type Infer } from "convex/values";

/** Tool categories. Keys are stable identifiers, labels live in the UI. */
export const CATEGORIES = [
  "power_tools",
  "hand_tools",
  "garden",
  "kitchen",
  "camping_outdoor",
  "cleaning",
  "ladders_access",
  "party_events",
  "moving_transport",
  "kids_baby",
  "sports",
  "electronics",
] as const;
export const vCategory = v.union(...CATEGORIES.map((c) => v.literal(c)));
export type Category = Infer<typeof vCategory>;

export const CONDITIONS = ["new", "like_new", "good", "fair", "worn"] as const;
export const vCondition = v.union(...CONDITIONS.map((c) => v.literal(c)));
export type Condition = Infer<typeof vCondition>;

/** Cool accents only (member page theming). */
export const ACCENTS = ["teal", "blue", "indigo", "green", "violet"] as const;
export const vAccent = v.union(...ACCENTS.map((c) => v.literal(c)));
export type Accent = Infer<typeof vAccent>;

/**
 * Coarse area of the neighbourhood a member lends from: one of six blocks of Palmetto Park.
 * Deliberately no address, street or coordinates; the item page draws only the block.
 */
export const AREAS = ["canal_side", "north_palms", "hibiscus_row", "lake_loop", "old_town", "bayview"] as const;
export const vArea = v.union(...AREAS.map((a) => v.literal(a)));
export type Area = Infer<typeof vArea>;

/**
 * Where a lender hands a tool over. Six public spots of Palmetto Park (fictional), or
 * "my_place" with a short note only the borrower of that loan sees. Set by the owner when
 * approving, deleted when the loan ends.
 */
export const HANDOVER_SPOTS = [
  { key: "library_steps", label: "Library steps" },
  { key: "lake_loop_park", label: "Lake Loop park entrance" },
  { key: "old_town_cafe", label: "Old Town café patio" },
  { key: "canal_boat_ramp", label: "Canal Side boat ramp" },
  { key: "garden_gate", label: "Community garden gate" },
  { key: "bayview_kiosk", label: "Bayview mailbox kiosk" },
] as const;
export type PublicSpot = (typeof HANDOVER_SPOTS)[number]["key"];
export const vHandoverSpot = v.union(...HANDOVER_SPOTS.map((s) => v.literal(s.key)), v.literal("my_place"));
export type HandoverSpot = Infer<typeof vHandoverSpot>;
export const vHandover = v.object({ spot: vHandoverSpot, note: v.optional(v.string()), time: v.optional(v.string()) });
export type Handover = Infer<typeof vHandover>;

/** Display name of a public spot; null for "my_place" (never sent to n8n, never public). */
export function publicSpotLabel(spot: HandoverSpot): string | null {
  return HANDOVER_SPOTS.find((s) => s.key === spot)?.label ?? null;
}

export const vRole = v.union(v.literal("admin"), v.literal("user"));
export type Role = Infer<typeof vRole>;

export const LOAN_STATUSES = ["pending", "approved", "declined", "cancelled", "returned"] as const;
export const vLoanStatus = v.union(...LOAN_STATUSES.map((s) => v.literal(s)));
export type LoanStatus = Infer<typeof vLoanStatus>;

export const LOAN_EVENT_TYPES = [
  "loan.requested",
  "loan.approved",
  "loan.declined",
  "loan.cancelled",
  "loan.returned",
] as const;
export const vLoanEventType = v.union(...LOAN_EVENT_TYPES.map((s) => v.literal(s)));
export type LoanEventType = Infer<typeof vLoanEventType>;

export const vAutomationKind = v.union(
  v.literal("request_notification"),
  v.literal("overdue_reminder"),
  v.literal("delivery_failed"),
  v.literal("workflow_error"),
);
export type AutomationKind = Infer<typeof vAutomationKind>;

export const vAutomationStatus = v.union(
  v.literal("queued"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("retried"),
);
export type AutomationStatus = Infer<typeof vAutomationStatus>;

export const vOutboxStatus = v.union(v.literal("pending"), v.literal("delivered"), v.literal("dead"));

/** Minimal payload sent to n8n for a request notification. Only what the message needs. */
export const vOutboxPayload = v.object({
  eventId: v.string(),
  type: vLoanEventType,
  loanId: v.string(),
  recipient: v.object({ firstName: v.string(), email: v.optional(v.string()) }),
  /** First name of the other person on the loan (borrower for the owner, owner for the borrower). Nothing else about them. */
  counterpart: v.optional(v.object({ firstName: v.string() })),
  tool: v.object({ name: v.string() }),
  dates: v.object({ start: v.string(), end: v.string() }),
  /** Only on loan.approved, only for public spots, only the spot's name. Never a note or "at my place". */
  handover: v.optional(v.object({ spot: v.string() })),
});
export type OutboxPayload = Infer<typeof vOutboxPayload>;

/** Field limits, shared by validation and tests. */
export const LIMITS = {
  toolName: { min: 2, max: 60 },
  description: { max: 500 },
  note: { max: 300 },
  bio: { max: 160 },
  firstName: { max: 40 },
  handoverNote: { max: 140 },
  handoverTime: { max: 40 },
  photosPerTool: 5,
  maxLoanDays: 30,
  maxImageBytes: 5 * 1024 * 1024,
} as const;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
