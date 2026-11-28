"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Scalloped outline around a w x h box: a ring of arcs, same seed every time. */
function cloudPath(w: number, h: number): string {
  const b = 20;
  const step = 62;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed % 1000) / 1000;
  };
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
    const r = (Math.hypot(x - px, y - py) * (0.56 + rnd() * 0.14)).toFixed(1);
    d += ` A${r},${r} 0 0 1 ${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Text card in a cloud shape, sized to its content. Until measured it is a plain rounded card. */
export function Cloud({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={size ? "cloud shaped rv" : "cloud rv"}>
      {size ? (
        <svg className="shape" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden>
          <path d={cloudPath(size.w, size.h)} />
        </svg>
      ) : null}
      <div className="cloud-in">{children}</div>
    </div>
  );
}
