import { Coffee, House, Library, Mailbox, Sailboat, Sprout, Trees, type LucideIcon } from "lucide-react";
import { HANDOVER_SPOTS, type HandoverSpot } from "../../convex/lib/validators";

export type { HandoverSpot };

/** A loan's handover as owner and borrower get it from Convex. */
export type HandoverView = { spot: HandoverSpot; note: string | null; time: string | null };

const ICONS: Record<HandoverSpot, LucideIcon> = {
  library_steps: Library,
  lake_loop_park: Trees,
  old_town_cafe: Coffee,
  canal_boat_ramp: Sailboat,
  garden_gate: Sprout,
  bayview_kiosk: Mailbox,
  my_place: House,
};

/** The six public spots plus "At my place", in the order the approve sheet shows them. */
export const SPOT_OPTIONS: { key: HandoverSpot; label: string; Icon: LucideIcon }[] = [
  ...HANDOVER_SPOTS.map((s) => ({ key: s.key as HandoverSpot, label: s.label, Icon: ICONS[s.key] })),
  { key: "my_place", label: "At my place", Icon: House },
];

export function spotIcon(spot: HandoverSpot): LucideIcon {
  return ICONS[spot];
}

/** "Library steps" or "Lea's place" (for the borrower) / "your place" (for the owner). */
export function spotName(h: HandoverView, ownerName: string | null): string {
  if (h.spot !== "my_place") return HANDOVER_SPOTS.find((s) => s.key === h.spot)?.label ?? "a public spot";
  return ownerName ? `${ownerName}'s place` : "your place";
}
