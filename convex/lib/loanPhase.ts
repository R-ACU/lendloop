import type { Doc } from "../_generated/dataModel";

/**
 * Derived, display-ready state of a loan.
 * "active" = approved and today within range; "overdue" = approved, not returned, endDate < today.
 */
export type LoanPhase =
  | "pending"
  | "upcoming"
  | "active"
  | "overdue"
  | "returned"
  | "declined"
  | "cancelled";

export function loanPhase(loan: Pick<Doc<"loans">, "status" | "startDate" | "endDate">, today: string): LoanPhase {
  if (loan.status !== "approved") return loan.status;
  if (loan.endDate < today) return "overdue";
  if (loan.startDate > today) return "upcoming";
  return "active";
}
