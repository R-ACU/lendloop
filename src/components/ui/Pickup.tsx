import { MapPin } from "lucide-react";
import { cn } from "@/lib/cn";
import type { HandoverView } from "@/lib/handover";

/**
 * Where a loan changes hands, for its borrower ("Pick up: Library on Main St, by the bike racks ·
 * Sat 10 to 12") or its owner ("Hand over: ..."). The note is free text the owner wrote when
 * approving; only these two people ever get it from Convex.
 */
export function Pickup({ handover, as, className }: { handover: HandoverView; as: "borrower" | "owner"; className?: string }) {
  return (
    <div className={cn("pickup", className)} data-testid="pickup">
      <span className="icirc" aria-hidden>
        <MapPin className="lucide" aria-hidden />
      </span>
      <span className="t">
        <span>
          {as === "borrower" ? "Pick up: " : "Hand over: "}
          <b>{handover.note}</b>
          {handover.time ? <span className="when"> · {handover.time}</span> : null}
        </span>
      </span>
    </div>
  );
}
