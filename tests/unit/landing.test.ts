/**
 * Landing page logic without a browser: the live "available right now" summary (counts per
 * category, newest names) and the landscape geometry (deterministic, sized in px, no gaps).
 */
import { describe, expect, it } from "vitest";
import { CATEGORY_META } from "../../src/lib/categories";
import { cloudEdge, cloudOutline, foldCount, horizon, landLayer, rng } from "../../src/lib/landscape";
import { categoryCounts, shelfTools, SHORT_LABEL, type PublicTool } from "../../src/lib/publicTools";

const ORDER = CATEGORY_META.map((c) => c.key);
const tool = (name: string, category: PublicTool["category"]): PublicTool => ({ _id: name, name, category });

// Newest first, as tools.listPublic returns them.
const TOOLS = [
  tool("Kids bike trailer", "kids_baby"),
  tool("Wheelbarrow", "garden"),
  tool("Pasta machine", "kitchen"),
  tool("Leaf blower", "garden"),
  tool("Hedge trimmer", "garden"),
  tool("Stand mixer", "kitchen"),
  tool("Cordless drill", "power_tools"),
];

describe("available right now", () => {
  it("counts tools per category, most first, ties in the app's category order", () => {
    expect(categoryCounts(TOOLS, ORDER)).toEqual([
      { key: "garden", count: 3 },
      { key: "kitchen", count: 2 },
      { key: "power_tools", count: 1 },
      { key: "kids_baby", count: 1 },
    ]);
    expect(categoryCounts([], ORDER)).toEqual([]);
  });

  it("shows the six newest by default and every tool of a picked category", () => {
    expect(shelfTools(TOOLS, null).map((t) => t.name)).toEqual(TOOLS.slice(0, 6).map((t) => t.name));
    expect(shelfTools(TOOLS, "garden").map((t) => t.name)).toEqual(["Wheelbarrow", "Leaf blower", "Hedge trimmer"]);
    expect(shelfTools(TOOLS, "sports")).toEqual([]);
  });

  it("has a short pill label for every category", () => {
    for (const key of ORDER) expect(SHORT_LABEL[key]).toMatch(/^[a-z &]+$/);
  });

  it("folds only the pills that do not fit next to the 'n more' pill", () => {
    expect(foldCount([100, 100, 100], 8, 400, 90)).toBe(0);
    // 100 + 8 + 100 = 208 fits before 400 - 90 - 8 = 302; the third ends at 316 and folds.
    expect(foldCount([100, 100, 100, 100], 8, 400, 90)).toBe(2);
    expect(foldCount([500, 100], 8, 400, 90)).toBe(2);
  });
});

describe("landscape geometry", () => {
  it("draws the same shapes for the same size and seed", () => {
    expect(horizon(1440, 210, ["a", "b", "c"], 4, true)).toEqual(horizon(1440, 210, ["a", "b", "c"], 4, true));
    expect(cloudEdge(900, 110)).toBe(cloudEdge(900, 110));
    expect(cloudOutline(600, 300)).toBe(cloudOutline(600, 300));
    const r = rng(3);
    const values = Array.from({ length: 200 }, r);
    for (const v of values) expect(v >= 0 && v < 1).toBe(true);
  });

  it("stacks hill layers back to front: only the last one (next section) stays still", () => {
    const { layers, amp } = horizon(1440, 210, ["h-mist", "h-sage", "h-leaf", "forest"], 4, false);
    expect(layers.map((l) => l.depth)).toEqual([1, 2 / 3, 1 / 3, 0]);
    expect(layers.at(-1)?.fill).toBe("forest");
    expect(amp).toBeCloseTo(210 * 0.34);
    expect(horizon(390, 210, ["a", "b"], 4, false).amp).toBeCloseTo(210 * 0.28);
  });

  it("fills every hill down below its box, so a sinking layer never shows a gap", () => {
    for (const { d } of horizon(1440, 210, ["a", "b", "c"], 8, true).layers) {
      expect(d).toMatch(/^M0,420 /);
      for (const [, y] of d.matchAll(/L[\d.]+,([\d.-]+)/g)) expect(+y).toBeLessThanOrEqual(420);
    }
    const { d, extra } = landLayer(1440, 560, { fill: "f1", seed: 71, crest: 0.22, amp: 0.1, depth: 1 });
    expect(extra).toBeCloseTo(560 * 0.45);
    expect(d.startsWith(`M0,${560 + extra + 4} `)).toBe(true);
  });

  it("keeps hills sized in px: a phone shows a slice of the same hills, not squeezed ones", () => {
    const crestY = (d: string) => [...d.matchAll(/L(\d+),([\d.]+)/g)].slice(1, 40).map((m) => +m[2]);
    const wide = horizon(1440, 210, ["a", "b"], 21, false).layers[0].d;
    const phone = horizon(390, 210, ["a", "b"], 21, false).layers[0].d;
    expect(crestY(phone)).toEqual(crestY(wide));
  });
});
