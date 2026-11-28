import type { Area } from "../../convex/lib/validators";

export type { Area };

/** The six blocks of Palmetto Park (a fictional neighbourhood). Members pick one; never an address. */
export const AREA_META: { key: Area; label: string }[] = [
  { key: "canal_side", label: "Canal Side" },
  { key: "north_palms", label: "North Palms" },
  { key: "hibiscus_row", label: "Hibiscus Row" },
  { key: "lake_loop", label: "Lake Loop" },
  { key: "old_town", label: "Old Town" },
  { key: "bayview", label: "Bayview" },
];

const BY_KEY = new Map(AREA_META.map((a) => [a.key, a]));

export function area(key: Area) {
  return BY_KEY.get(key) ?? AREA_META[0];
}
