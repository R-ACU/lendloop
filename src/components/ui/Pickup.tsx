import { createElement } from "react";
import { cn } from "@/lib/cn";
import { spotIcon, spotName, type HandoverView } from "@/lib/handover";

/**
 * Where a loan changes hands, for its borrower ("Pick up at Library steps · Sat 10 to 12") or
 * its owner ("Hand over at your place"). The note exists only for "at my place" and only these
 * two people ever get it from Convex.
 */
export function Pickup({
  handover,
  ownerName,
  as,
  className,
}: {
  handover: HandoverView;
  /** The lender's first name for the borrower's view; ignored for the owner's view. */
  ownerName: string | null;
  as: "borrower" | "owner";
  className?: string;
}) {
  const name = spotName(handover, as === "borrower" ? ownerName : null);
  return (
    <div className={cn("pickup", className)} data-testid="pickup">
      <span className="icirc" aria-hidden>
        {createElement(spotIcon(handover.spot), { className: "lucide", "aria-hidden": true })}
      </span>
      <span className="t">
        <span>
          {as === "borrower" ? "Pick up at " : "Hand over at "}
          <b>{name}</b>
          {handover.time ? ` · ${handover.time}` : ""}
        </span>
        {handover.note ? <small>{handover.note}</small> : null}
      </span>
    </div>
  );
}
