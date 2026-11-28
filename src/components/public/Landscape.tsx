"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Wordmark } from "@/components/brand/Wordmark";
import { motionReduced } from "@/lib/motion";
import { cloudEdge, horizon, landLayer, ribbonWave, type LandSpec } from "@/lib/landscape";

/*
 * Landscape pieces of the landing page. Each piece measures its box after hydration and draws
 * its hills for the real size (hills are sized in px and keep their shape on any width). Only
 * the pieces in the first screen (`eager`: hero hills, ribbon) are also drawn on the server, for
 * a 1440 px page cropped to the viewport; the rest would add ~150 KB of path data to the HTML,
 * so below the fold the bands show their flat colour until the page is interactive.
 * Scroll motion (LandingMotion) only moves the layers with transform.
 */

type Size = { w: number; h: number };

/** Box size after hydration, kept current with a ResizeObserver; null on the server. */
function useBox<T extends HTMLElement>(): [React.RefObject<T | null>, Size | null] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    // New geometry: LandingMotion places the new layers for the current scroll position.
    if (size) window.dispatchEvent(new Event("lp-geometry"));
  }, [size]);
  return [ref, size];
}

const SSR_W = 1440;

/**
 * Layered hills between two sections. `fills` are landing tokens back to front; the last is the
 * colour of the next section. `from` is the colour of the section above (none in the hero).
 */
export function Horizon({
  fills,
  seed,
  grass = false,
  from,
  className,
  ssrHeight = 210,
  eager = false,
}: {
  fills: string[];
  seed: number;
  grass?: boolean;
  from?: string;
  className?: string;
  ssrHeight?: number;
  eager?: boolean;
}) {
  const [ref, size] = useBox<HTMLDivElement>();
  const W = size?.w || SSR_W;
  const H = size?.h || ssrHeight;
  const draw = !!size || eager;
  const { layers, amp } = useMemo(() => (draw ? horizon(W, H, fills, seed, grass) : { layers: [], amp: 0 }), [draw, W, H, fills, seed, grass]);
  return (
    <div
      ref={ref}
      className={className ? `lp-hz ${className}` : "lp-hz"}
      data-amp={amp.toFixed(1)}
      style={from ? ({ "--from": `var(--lp-${from})` } as CSSProperties) : undefined}
      aria-hidden
    >
      {layers.map((l, i) => (
        <svg
          key={i}
          className="lp-ly"
          data-depth={l.depth}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio={size ? "none" : "xMidYMax slice"}
          focusable="false"
        >
          <path d={l.d} style={{ fill: `var(--lp-${l.fill})` }} />
        </svg>
      ))}
    </div>
  );
}

/** Scalloped cream edge hanging over the final sky. */
export function CloudEdge() {
  const [ref, size] = useBox<HTMLDivElement>();
  const W = size?.w || SSR_W;
  const H = size?.h || 110;
  const d = useMemo(() => (size ? cloudEdge(W, H) : ""), [size, W, H]);
  return (
    <div ref={ref} className="lp-cedge" aria-hidden>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={size ? "none" : "xMidYMin slice"} focusable="false">
        <path d={d} />
      </svg>
    </div>
  );
}

const LAND: LandSpec[] = [
  { fill: "f1", seed: 71, crest: 0.22, amp: 0.1, depth: 1 },
  { fill: "f2", seed: 72, crest: 0.38, amp: 0.09, depth: 0.75 },
  { fill: "f3", seed: 73, crest: 0.5, amp: 0.08, depth: 0.55 },
  { fill: "f4", seed: 74, crest: 0.72, amp: 0.05, depth: 0.22, grass: 1 },
  { fill: "f5", seed: 75, crest: 0.88, amp: 0.03, depth: 0, grass: 2 },
];
const WORD_DEPTH = 0.42;

/** Footer landscape: five layers of hills and grass with the giant wordmark between them. */
export function FooterLand() {
  const [ref, size] = useBox<HTMLDivElement>();
  const W = size?.w || SSR_W;
  const H = size?.h || 560;
  const layers = useMemo(() => LAND.map((spec) => ({ spec, ...(size ? landLayer(W, H, spec) : { d: "", extra: H * 0.45 }) })), [size, W, H]);
  const layer = (i: number) => {
    const { spec, d, extra } = layers[i];
    return (
      <div key={spec.seed} className="lp-layer" data-land={spec.depth} style={{ top: -extra }}>
        <svg viewBox={`0 0 ${W} ${H + extra}`} preserveAspectRatio={size ? "none" : "xMidYMax slice"} focusable="false">
          <path d={d} style={{ fill: `var(--lp-${spec.fill})` }} />
        </svg>
      </div>
    );
  };
  return (
    <div ref={ref} className="lp-land" aria-hidden>
      {layer(0)}
      {layer(1)}
      {layer(2)}
      <div className="lp-word" data-land={WORD_DEPTH} data-word="">
        <Wordmark />
      </div>
      {layer(3)}
      {layer(4)}
    </div>
  );
}

/* U+E000 is the brand's flower separator in LendLoop Display. */
const RIBBON = [
  "your neighbour's drill is closer than the hardware store",
  "hurricane season? the ladder's two doors down",
  "borrow what you need",
  "lend what you don't",
  "free since 2019",
].join(" \ue000 ") + " \ue000 ";

/**
 * Lime ribbon along the hero crest with the brand lines running on it. Runs only while it is on
 * screen and the visitor allows motion; it moves the text along the path (startOffset).
 */
export function Ribbon() {
  const [ref, size] = useBox<HTMLDivElement>();
  const W = size?.w || SSR_W;
  const H = size?.h || 150;
  const wave = useMemo(() => ribbonWave(W, H), [W, H]);
  const measure = useRef<SVGTextElement>(null);
  const path = useRef<SVGTextPathElement>(null);
  const [len, setLen] = useState(1600);

  useLayoutEffect(() => {
    const m = measure.current;
    if (!m) return;
    const read = () => setLen(m.getComputedTextLength() || 1600);
    read();
    // The display face swaps in after the first paint: measure again once it is there.
    document.fonts?.ready.then(read);
  }, [wave.fontSize]);

  useEffect(() => {
    const el = ref.current;
    const tp = path.current;
    if (!el || !tp || motionReduced()) return;
    let on = false;
    let frame = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      tp.setAttribute("startOffset", (-(((t - t0) * 0.045) % len)).toFixed(1));
      frame = on ? requestAnimationFrame(tick) : 0;
    };
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !frame) frame = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [ref, len]);

  const repeats = Math.ceil((W + 200) / len) + 1;
  return (
    <div ref={ref} className="lp-ribbon" aria-hidden>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={size ? "none" : "xMidYMid slice"} focusable="false">
        <defs>
          <path id="lp-ribbon-path" d={wave.d} />
        </defs>
        <use href="#lp-ribbon-path" className="lp-band" style={{ strokeWidth: wave.band }} />
        <text style={{ fontSize: wave.fontSize }}>
          <textPath ref={path} href="#lp-ribbon-path">
            {RIBBON.repeat(repeats)}
          </textPath>
        </text>
        <text ref={measure} style={{ fontSize: wave.fontSize, visibility: "hidden" }}>
          {RIBBON}
        </text>
      </svg>
    </div>
  );
}
