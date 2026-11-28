/**
 * Colour tokens in src/app/globals.css: complete, six-digit hex, WCAG AA in light, dark, the forest
 * island and every member page accent, the accent stays green (lime is a fill, never text on
 * cream), and no gradients, glow or grain.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { modeScript, MODE_KEY } from "../../src/lib/theme";

const css = readFileSync(path.resolve(import.meta.dirname, "../../src/app/globals.css"), "utf8");

/** Declarations of the rule whose selector is exactly `selector` (at the start of a line). */
function block(selector: string): Record<string, string> {
  const re = new RegExp(`^${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{`, "m");
  const match = re.exec(css);
  if (!match) throw new Error(`missing block ${selector}`);
  const open = match.index + match[0].length;
  const close = css.indexOf("}", open);
  const vars: Record<string, string> = {};
  for (const m of css.slice(open, close).matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

const light = block(":root");
const dark = block(".dark");
const island = block(".island");

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return (h + 360) % 360;
}

const HEX = /^#[0-9a-f]{6}$/;
const COLOUR_TOKENS = [
  "bg", "card", "inner", "hover", "text", "muted", "faint", "acc", "acc-hover", "on-acc", "acc-soft", "acc-ink",
  "lime", "lime-hover", "on-lime", "lime-muted", "sage", "sky",
  "blue-soft", "blue-ink", "red", "red-soft", "red-ink", "ind", "on-ind", "menu", "tip", "switch-knob",
  "island", "island-inner", "island-hover", "pp-teal", "pp-blue", "pp-indigo", "pp-green", "pp-violet", "glass",
];

/** Resolves `var(--x)` inside a palette. */
function resolve(palette: Record<string, string>, token: string): string {
  if (token.startsWith("#")) return token;
  let value = palette[token];
  for (let i = 0; i < 4 && value?.startsWith("var(--"); i++) value = palette[value.slice(6, -1)];
  return value;
}

/** [foreground, background, minimum, what] */
const TEXT_PAIRS: [string, string, number, string][] = [
  ...["bg", "card", "inner", "hover", "menu"].flatMap((bg) => ["text", "muted"].map((fg): [string, string, number, string] => [fg, bg, 4.5, "text"])),
  ["on-acc", "acc", 4.5, "primary button"],
  ["on-acc", "acc-hover", 4.5, "primary button, hover"],
  ["acc-ink", "acc-soft", 4.5, "available / approved pill"],
  ["acc-ink", "card", 4.5, "accent text"],
  ["blue-ink", "blue-soft", 4.5, "pending pill"],
  ["red-ink", "red-soft", 4.5, "overdue pill"],
  ["red-ink", "card", 4.5, "error text"],
  ["on-ind", "ind", 4.5, "selected nav item"],
  ["#ffffff", "tip", 4.5, "tooltip and toast"],
  ["acc", "card", 3, "icons, focus ring, switch"],
  ["on-lime", "lime", 4.5, "lime pill, call to action"],
  ["on-lime", "lime-hover", 4.5, "lime pill, hover"],
  ["lime-muted", "lime", 4.5, "secondary text on a lime card"],
  ["text", "sage", 4.5, "text on a sage card"],
  ["muted", "sage", 4.5, "secondary text on a sage card"],
  ["acc-ink", "sage", 4.5, "headings on a sage card"],
  ["acc-ink", "bg", 4.5, "display headings on the page"],
  ["text", "sky", 4.5, "text on a sky card"],
  ["red", "card", 3, "overdue bar and dots"],
  ...["pp-teal", "pp-blue", "pp-indigo", "pp-green", "pp-violet"].map((bg): [string, string, number, string] => ["#121514", bg, 4.5, "avatar initial"]),
];

describe("stylesheet rules", () => {
  it("uses no gradients, glows, grain or outside resources", () => {
    const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/gradient\(/i);
    expect(code).not.toMatch(/url\(/i);
    expect(code).not.toMatch(/https?:\/\//i);
    expect(code).not.toMatch(/text-shadow|drop-shadow|filter:\s*url|noise|grain/i);
  });

  it("turns every animation and transition off for reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*, \*::before, \*::after \{ animation: none !important; transition: none !important;/);
  });

  it("writes every literal colour as six-digit hex (alpha only inside rgb() for shadows and glass)", () => {
    const literal = [...css.matchAll(/#[0-9a-fA-F]+\b/g)].map((m) => m[0]);
    for (const hex of literal) expect(hex, hex).toMatch(HEX);
    expect(css).not.toMatch(/hsla?\(|oklch\(|color-mix\(/i);
  });
});

for (const [mode, palette] of [
  ["light", light],
  ["dark", { ...light, ...dark }],
] as const) {
  describe(`${mode} mode`, () => {
    it("has every colour token as a six-digit hex value", () => {
      for (const token of COLOUR_TOKENS) expect(palette[token], token).toMatch(HEX);
    });

    it.each(TEXT_PAIRS)("%s on %s reaches %s:1 (%s)", (fg, bg, min) => {
      expect(contrast(resolve(palette, fg), resolve(palette, bg))).toBeGreaterThanOrEqual(min);
    });

    it("keeps the accent a calm green or blue, never yellow, orange or red", () => {
      const h = hue(palette.acc);
      expect(h).toBeGreaterThanOrEqual(120);
      expect(h).toBeLessThanOrEqual(265);
    });

    it("is not blue-tinted in dark mode: surfaces stay deep forest or near-black", () => {
      if (mode !== "dark") return;
      for (const token of ["bg", "card", "inner", "hover"]) {
        const [r, , b] = [1, 3, 5].map((i) => parseInt(palette[token].slice(i, i + 2), 16));
        expect(b - r, token).toBeLessThanOrEqual(6);
      }
    });
  });
}

describe("forest island (dark card in both modes)", () => {
  for (const [mode, base] of [
    ["light", light],
    ["dark", { ...light, ...dark }],
  ] as const) {
    const palette = { ...base, ...island };
    it.each([
      ["text", "card"],
      ["muted", "card"],
      ["text", "inner"],
      ["muted", "inner"],
      ["muted", "hover"],
      ["red-ink", "red-soft"],
      ["acc-ink", "acc-soft"],
      ["on-acc", "acc"],
      ["acc", "card"],
    ])(`${mode}: %s on %s reaches 4.5:1`, (fg, bg) => {
      expect(contrast(resolve(palette, fg), resolve(palette, bg))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("member page accents", () => {
  for (const accent of ["blue", "indigo", "green", "violet"]) {
    for (const [mode, palette] of [
      ["light", { ...light, ...block(`.pa-${accent}`) }],
      ["dark", { ...light, ...dark, ...block(`.dark .pa-${accent}`) }],
    ] as const) {
      it(`${accent}, ${mode}: buttons, pills and icons reach AA and the hue stays cool`, () => {
        expect(contrast(palette["on-acc"], palette.acc)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(palette["on-acc"], palette["acc-hover"])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(palette["acc-ink"], palette["acc-soft"])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(palette.acc, palette.card)).toBeGreaterThanOrEqual(3);
        const h = hue(palette.acc);
        expect(h).toBeGreaterThanOrEqual(120);
        expect(h).toBeLessThanOrEqual(265);
      });
    }
  }
});

describe("mode head script", () => {
  function run(stored: string | null, throws = false): boolean {
    const classes = new Set<string>();
    const window = {
      get localStorage() {
        if (throws) throw new Error("blocked");
        return { getItem: (key: string) => (key === MODE_KEY ? stored : null) };
      },
    };
    const document = { documentElement: { classList: { add: (c: string) => classes.add(c) } } };
    new Function("window", "document", modeScript())(window, document);
    return classes.has("dark");
  }

  it("starts light and turns dark only for the exact stored value", () => {
    expect(run(null)).toBe(false);
    expect(run("dark")).toBe(true);
    for (const v of ["light", "Dark", "dark ", "1", "<script>"]) expect(run(v)).toBe(false);
  });

  it("survives blocked storage and contains no markup", () => {
    expect(run(null, true)).toBe(false);
    expect(modeScript()).not.toMatch(/<\/?script/i);
  });
});

describe("landing palette (.landing, .dark .landing)", () => {
  const lightLp = block(".landing");
  const darkLp = { ...lightLp, ...block(".dark .landing") };
  const TOKENS = Object.keys(lightLp).filter((k) => k.startsWith("lp-") && lightLp[k].startsWith("#"));
  /** [foreground, background, minimum, what] */
  const PAIRS: [string, string, number, string][] = [
    ...["lp-cream", "lp-paper", "lp-soft"].flatMap((bg) => ["lp-ink", "lp-muted"].map((fg): [string, string, number, string] => [fg, bg, 4.5, "text on the page"])),
    ["lp-ink", "lp-sage", 4.5, "text on sage"],
    ["lp-sage-muted", "lp-sage", 4.5, "secondary text on sage"],
    ["lp-sage-muted", "lp-sage-soft", 4.5, "lender chip"],
    ["lp-on-forest", "lp-forest", 4.5, "text on forest"],
    ["lp-on-forest", "lp-forest-2", 4.5, "category pill"],
    ["lp-on-forest", "lp-forest-3", 4.5, "category pill, hover"],
    ["lp-forest-muted", "lp-forest", 4.5, "secondary text on forest"],
    ["lp-forest-muted", "lp-plist-no", 4.5, "never-shown item"],
    ["lp-lime", "lp-forest", 4.5, "count in a pill, live number"],
    ["lp-on-lime", "lp-lime", 4.5, "lime pill"],
    ["lp-on-lime", "lp-lime-h", 4.5, "lime pill, hover"],
    ["lp-lime-muted", "lp-lime", 4.5, "secondary text on the lime review"],
    ["lp-mark-ink", "lp-mark", 4.5, "highlighted words in the FAQ"],
    ["lp-pcard-ink", "lp-pcard", 4.5, "privacy card"],
    ["lp-foot-ink", "lp-f5", 4.5, "footer links"],
    ["lp-foot-muted", "lp-f5", 4.5, "footer text"],
    ["lp-lime", "lp-f5", 4.5, "footer headings"],
    ["lp-fern", "lp-cream", 3, "accent words in display headings (24 px and up)"],
    ["lp-red-mark", "lp-plist-no-ic", 3, "red never-shown icon"],
  ];

  for (const [mode, palette] of [
    ["light", lightLp],
    ["dark", darkLp],
  ] as const) {
    it(`${mode}: every colour token is a six-digit hex value`, () => {
      expect(TOKENS.length).toBeGreaterThan(40);
      for (const token of TOKENS) expect(palette[token], token).toMatch(HEX);
    });

    it.each(PAIRS)(`${mode}: %s on %s reaches %s:1 (%s)`, (fg, bg, min) => {
      expect(contrast(palette[fg], palette[bg])).toBeGreaterThanOrEqual(min);
    });
  }

  it("dark landscape stays deep green or near-black, never blue", () => {
    for (const token of TOKENS.filter((t) => !["lp-red-mark"].includes(t))) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(darkLp[token].slice(i, i + 2), 16));
      expect(b - Math.max(r, g), token).toBeLessThanOrEqual(0);
      expect(b - r, token).toBeLessThanOrEqual(12);
    }
  });

  it("dark hill layers between sections are lighter than the sections they join (visible depth)", () => {
    const lum = (t: string) => luminance(darkLp[t]);
    for (const hill of ["lp-h-mist", "lp-h-sage", "lp-h-moss", "lp-h-leaf", "lp-h-fern", "lp-h-forest-2"]) {
      expect(lum(hill), hill).toBeGreaterThan(lum("lp-cream"));
      expect(lum(hill), hill).toBeGreaterThan(lum("lp-sage"));
    }
  });
});
