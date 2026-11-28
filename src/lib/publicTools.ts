import type { Category } from "../../convex/lib/validators";

/** What the public list carries per tool (`tools.listPublic`): nothing beyond id, name and category. */
export type PublicTool = { _id: string; name: string; category: Category };

/** Short pill labels of the landing page ("camping" instead of "Camping & outdoor"). */
export const SHORT_LABEL: Record<Category, string> = {
  power_tools: "power tools",
  hand_tools: "hand tools",
  garden: "garden",
  kitchen: "kitchen",
  camping_outdoor: "camping",
  cleaning: "cleaning",
  ladders_access: "ladders",
  party_events: "party",
  moving_transport: "moving",
  kids_baby: "kids & baby",
  sports: "sports",
  electronics: "electronics",
};

/**
 * Categories that have tools, with their counts, most tools first; ties keep the order of
 * `display` (the app's category order).
 */
export function categoryCounts(tools: PublicTool[], display: readonly Category[]): { key: Category; count: number }[] {
  const counts = new Map<Category, number>();
  for (const t of tools) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  return display
    .filter((key) => counts.has(key))
    .map((key) => ({ key, count: counts.get(key)! }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Tools on the shelf: every tool of the picked category, or the `newest` most recent ones.
 * `listPublic` returns newest first.
 */
export function shelfTools(tools: PublicTool[], picked: Category | null, newest = 6): PublicTool[] {
  return picked ? tools.filter((t) => t.category === picked) : tools.slice(0, newest);
}
