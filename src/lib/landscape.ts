/*
 * Geometry of the landing landscape: layered hills between sections, the grass footer, the
 * scalloped cloud edges and the ribbon along the hero crest. Pure functions with a seeded random
 * generator, so the server and the browser draw the same shapes for the same size.
 */

/** Seeded pseudo-random numbers in [0, 1). */
export function rng(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s % 10000) / 10000;
  };
}

export type Crest = (x: number) => number;

/** Crest line y(x): two hill frequencies sized in px, so hills keep their shape at any width. */
export function crest(base: number, amp: number, r: () => number): Crest {
  const w1 = 520 + r() * 420;
  const w2 = 190 + r() * 140;
  const p1 = r() * 6.28;
  const p2 = r() * 6.28;
  const k2 = 0.28 + r() * 0.14;
  return (x) => base - amp * ((1 - k2) * Math.sin((x / w1) * 6.283 + p1) + k2 * Math.sin((x / w2) * 6.283 + p2));
}

/** Filled hill under the crest down to H + extra; `grass` adds small (1) or tall (2) blades on the crest. */
export function hillPath(W: number, H: number, f: Crest, grass: 0 | 1 | 2, r: () => number, extra: number): string {
  const step = 8;
  let d = `M0,${H + extra} L0,${f(0).toFixed(1)}`;
  for (let x = step; x <= W + step; x += step) d += ` L${x},${f(x).toFixed(1)}`;
  d += ` L${W + step},${H + extra} Z`;
  if (grass) {
    const big = grass === 2;
    let x = -4;
    while (x < W + 8) {
      const h = (big ? 16 : 7) + r() * (big ? 34 : 15);
      const lean = (r() - 0.5) * (big ? 16 : 8);
      const w = 2.4 + r() * 2.2;
      const y = f(x) + 3;
      d +=
        ` M${(x - w).toFixed(1)},${y.toFixed(1)} Q${(x + lean * 0.3).toFixed(1)},${(y - h * 0.6).toFixed(1)} ${(x + lean).toFixed(1)},${(y - h).toFixed(1)}` +
        ` Q${(x + w * 0.4).toFixed(1)},${(y - h * 0.5).toFixed(1)} ${(x + w).toFixed(1)},${y.toFixed(1)} Z`;
      x += (big ? 4 : 5) + r() * (big ? 6 : 9);
    }
  }
  return d;
}

export type HillLayer = { d: string; fill: string; depth: number };

/**
 * Hills between two sections, back to front. The last layer has the colour of the next section
 * and never moves (depth 0); layers further back sink deeper while the band scrolls in.
 */
export function horizon(W: number, H: number, fills: string[], seed: number, grass: boolean): { layers: HillLayer[]; amp: number } {
  const r = rng(seed);
  const n = fills.length;
  const layers = fills.map((fill, i) => {
    const t = n === 1 ? 1 : i / (n - 1);
    const f = crest(H * (0.2 + 0.46 * t), H * (0.17 - 0.08 * t), r);
    const d = hillPath(W, H, f, grass && i === n - 2 ? 1 : 0, r, H);
    return { d, fill, depth: (n - 1 - i) / Math.max(1, n - 1) };
  });
  return { layers, amp: H * (W < 700 ? 0.28 : 0.34) };
}

export type LandSpec = { fill: string; seed: number; crest: number; amp: number; depth: number; grass?: 0 | 1 | 2 };

/** One footer landscape layer, drawn into W x (H + extra) so it can sink without a gap. */
export function landLayer(W: number, H: number, spec: LandSpec): { d: string; extra: number } {
  const r = rng(spec.seed);
  const extra = H * 0.45;
  const f0 = crest(H * spec.crest, H * spec.amp, r);
  return { d: hillPath(W, H + extra, (x) => f0(x) + extra, spec.grass ?? 0, r, 4), extra };
}

/** Scalloped lower edge hanging from the top of a box (the cream "cloud" over the final sky). */
export function cloudEdge(W: number, H: number): string {
  const r = rng(5);
  const phone = W < 700;
  let x = W + 10;
  let d = `M-10,-2 L${W + 10},-2 L${x},${(H * 0.35).toFixed(1)}`;
  while (x > -10) {
    const s = Math.min(x + 10, (phone ? 60 : 90) + r() * (phone ? 60 : 110));
    const nx = x - s;
    const ny = H * (0.25 + r() * 0.2);
    const rad = s * (0.55 + r() * 0.12);
    d += ` A${rad.toFixed(1)},${rad.toFixed(1)} 0 0 1 ${nx.toFixed(1)},${ny.toFixed(1)}`;
    x = nx;
  }
  return `${d} Z`;
}

/** Cloud outline around a w x h text card: a ring of arcs. */
export function cloudOutline(w: number, h: number): string {
  const b = 18;
  const step = w < 420 ? 48 : 62;
  const r = rng(7);
  const pts: [number, number][] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k < n; k++) pts.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  };
  edge(b, b, w - b, b);
  edge(w - b, b, w - b, h - b);
  edge(w - b, h - b, b, h - b);
  edge(b, h - b, b, b);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let k = 1; k <= pts.length; k++) {
    const [x, y] = pts[k % pts.length];
    const [px, py] = pts[k - 1];
    const rad = (Math.hypot(x - px, y - py) * (0.56 + r() * 0.14)).toFixed(1);
    d += ` A${rad},${rad} 0 0 1 ${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Wave the hero ribbon follows; band width and font size depend on the width. */
export function ribbonWave(W: number, H: number): { d: string; fontSize: number; band: number } {
  const phone = W < 700;
  const amp = phone ? 14 : 26;
  const wl = phone ? 520 : 1100;
  let d = `M-60,${(H / 2).toFixed(1)}`;
  for (let x = -60; x <= W + 60; x += 10) d += ` L${x},${(H / 2 + amp * Math.sin((x / wl) * 6.283 + 1.1)).toFixed(1)}`;
  return { d, fontSize: phone ? 19 : 30, band: phone ? 40 : 62 };
}

/**
 * How many category pills fold into "n more" so the rest fits on one line.
 * `widths` are the pills in order, `gap` the space between them, `W` the row width,
 * `moreW` the width of the "n more" pill. Zero when everything fits.
 */
export function foldCount(widths: number[], gap: number, W: number, moreW: number): number {
  const total = widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, widths.length - 1);
  if (total <= W) return 0;
  let x = 0;
  let folded = 0;
  widths.forEach((w, i) => {
    const right = x + w;
    if (right > W - moreW - gap) folded = folded || widths.length - i;
    x = right + gap;
  });
  return folded;
}
