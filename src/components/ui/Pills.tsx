import { fmtDay } from "@/lib/dates";
import { cn } from "@/lib/cn";

export type AvailabilityView =
  | { state: "available" }
  | { state: "requested"; pending: number }
  | { state: "on_loan"; backOn: string }
  | { state: "overdue"; backOn: string; daysOverdue: number };

export type LoanPhase = "pending" | "upcoming" | "active" | "overdue" | "returned" | "declined" | "cancelled";

const PHASE_LABEL: Record<LoanPhase, string> = {
  pending: "Pending",
  upcoming: "Approved",
  active: "Active",
  overdue: "Overdue",
  returned: "Returned",
  declined: "Declined",
  cancelled: "Cancelled",
};

export function Pill({ tone, children, className }: { tone: string; children: React.ReactNode; className?: string }) {
  return <span className={cn("pill", `p-${tone}`, className)}>{children}</span>;
}

/** Status pill of a loan phase. Active shows its due date, overdue its days. */
export function PhasePill({ phase, endDate, daysOverdue, className }: { phase: LoanPhase; endDate?: string; daysOverdue?: number; className?: string }) {
  if (phase === "active" && endDate) return <Pill tone="active" className={className}>Due {fmtDay(endDate)}</Pill>;
  if (phase === "overdue" && daysOverdue) return <Pill tone="overdue" className={className}>{daysOverdue}d overdue</Pill>;
  return <Pill tone={phase} className={className}>{PHASE_LABEL[phase]}</Pill>;
}

export function availabilityText(a: AvailabilityView): string {
  switch (a.state) {
    case "available":
      return "Available";
    case "requested":
      return "Requested";
    case "on_loan":
      return `Back ${fmtDay(a.backOn)}`;
    case "overdue":
      return `${a.daysOverdue}d overdue`;
  }
}

/** Pill that floats on a photo. */
export function PhotoPill({ availability }: { availability: AvailabilityView }) {
  const cls = availability.state === "on_loan" ? "" : availability.state;
  return <span className={cn("ppill", cls)}>{availabilityText(availability)}</span>;
}

/** Same as PhotoPill, as an inline status pill. */
export function AvailabilityPill({ availability }: { availability: AvailabilityView }) {
  const tone = availability.state === "on_loan" ? "loan" : availability.state;
  return <Pill tone={tone}>{availabilityText(availability)}</Pill>;
}
