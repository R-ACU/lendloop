import type { Area } from "../../convex/lib/validators";

export type { Area };

/**
 * The six blocks of Palmetto Park (a fictional neighbourhood) as drawn on the item page map.
 * Coordinates are positions on our own drawing (viewBox 0 0 640 400), not on Earth.
 */
export const AREA_META: { key: Area; label: string; x: number; y: number; w: number; h: number }[] = [
  { key: "north_palms", label: "North Palms", x: 36, y: 30, w: 226, h: 120 },
  { key: "lake_loop", label: "Lake Loop", x: 292, y: 30, w: 312, h: 120 },
  { key: "hibiscus_row", label: "Hibiscus Row", x: 36, y: 180, w: 146, h: 82 },
  { key: "old_town", label: "Old Town", x: 212, y: 180, w: 200, h: 82 },
  { key: "bayview", label: "Bayview", x: 442, y: 180, w: 162, h: 82 },
  { key: "canal_side", label: "Canal Side", x: 36, y: 292, w: 568, h: 78 },
];

const BY_KEY = new Map(AREA_META.map((a) => [a.key, a]));

export function area(key: Area) {
  return BY_KEY.get(key) ?? AREA_META[0];
}

/** Rough walking minutes between two blocks: centre distance on the drawing, at least 2 min. */
export function walkMinutes(from: Area, to: Area): number {
  if (from === to) return 0;
  const a = area(from);
  const b = area(to);
  const d = Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));
  return Math.max(2, Math.round(d / 45));
}
