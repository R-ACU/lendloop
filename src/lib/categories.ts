import {
  Baby,
  ChefHat,
  Drill,
  Dumbbell,
  PartyPopper,
  Projector,
  SprayCan,
  Sprout,
  Tent,
  Truck,
  WavesLadder,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Category, Condition } from "../../convex/lib/validators";

export type { Category, Condition };

/** Display order, labels and Lucide icons of the twelve categories (keys come from Convex). */
export const CATEGORY_META: { key: Category; label: string; Icon: LucideIcon }[] = [
  { key: "power_tools", label: "Power tools", Icon: Drill },
  { key: "hand_tools", label: "Hand tools", Icon: Wrench },
  { key: "garden", label: "Garden", Icon: Sprout },
  { key: "kitchen", label: "Kitchen", Icon: ChefHat },
  { key: "camping_outdoor", label: "Camping & outdoor", Icon: Tent },
  { key: "cleaning", label: "Cleaning", Icon: SprayCan },
  { key: "ladders_access", label: "Ladders & access", Icon: WavesLadder },
  { key: "party_events", label: "Party & events", Icon: PartyPopper },
  { key: "moving_transport", label: "Moving & transport", Icon: Truck },
  { key: "kids_baby", label: "Kids & baby", Icon: Baby },
  { key: "sports", label: "Sports", Icon: Dumbbell },
  { key: "electronics", label: "Electronics", Icon: Projector },
];

const BY_KEY = new Map(CATEGORY_META.map((c) => [c.key, c]));

export function category(key: Category) {
  return BY_KEY.get(key) ?? CATEGORY_META[0];
}

/** Conditions, best first. `rank` drives the four-step condition bar (worn = 0). */
export const CONDITION_META: { key: Condition; label: string; rank: number }[] = [
  { key: "new", label: "New", rank: 4 },
  { key: "like_new", label: "Like new", rank: 4 },
  { key: "good", label: "Good", rank: 3 },
  { key: "fair", label: "Fair", rank: 2 },
  { key: "worn", label: "Worn", rank: 1 },
];

export function condition(key: Condition) {
  return CONDITION_META.find((c) => c.key === key) ?? CONDITION_META[2];
}
