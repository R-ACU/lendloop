"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cloudOutline } from "@/lib/landscape";

/** Text card in a cloud shape, sized to its content. Until measured it is a plain rounded card. */
export function Cloud({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={size ? "lp-cloud is-shaped" : "lp-cloud"}>
      {size ? (
        <svg className="lp-cloud-shape" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden focusable="false">
          <path d={cloudOutline(size.w, size.h)} />
        </svg>
      ) : null}
      <div className="lp-cloud-in">{children}</div>
    </div>
  );
}
