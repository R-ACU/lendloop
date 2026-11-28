"use client";

import { useEffect } from "react";
import { motionReduced } from "@/lib/motion";

function format(value: number, fmt: string | undefined): string {
  if (fmt === "money") return `$${value.toFixed(1)}M`;
  if (fmt === "dec") return value.toFixed(1);
  return Math.round(value).toLocaleString("en-US");
}

/**
 * Scroll motion of the landing page, cheap enough for weak laptops:
 * - blocks below the fold (`.rv`, `.pop`) wait hidden and rise in once when they scroll into
 *   view (IntersectionObserver, transform and opacity only). Everything already on screen at
 *   hydration stays as it is, so text is never hidden on load and works without JavaScript.
 * - numbers with `data-count` count up once on the same trigger; the server HTML holds the final value.
 * - the hero photo and `[data-par]` photos drift slowly (one rAF per scroll, transform only).
 * Reduced motion switches all of it off.
 */
export function LandingMotion() {
  useEffect(() => {
    if (motionReduced()) return;
    const root = document.querySelector(".landing");
    if (!root) return;
    const fold = window.innerHeight;
    const frames: number[] = [];

    const countUp = (el: HTMLElement) => {
      const end = parseFloat(el.dataset.count ?? "0");
      const fmt = el.dataset.fmt;
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 1400);
        el.textContent = format(end * (1 - Math.pow(1 - p, 4)), fmt);
        if (p < 1) frames.push(requestAnimationFrame(tick));
      };
      frames.push(requestAnimationFrame(tick));
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          io.unobserve(el);
          el.classList.remove("rv-wait");
          el.classList.add("rv-in");
          if (el.dataset.count) countUp(el);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const el of root.querySelectorAll<HTMLElement>(".rv, .pop, [data-count]")) {
      if (el.getBoundingClientRect().top < fold) continue;
      if (el.dataset.count) el.textContent = format(0, el.dataset.fmt);
      else el.classList.add("rv-wait");
      io.observe(el);
    }

    const hero = root.querySelector<HTMLElement>(".hero-bg");
    const drifting = [...root.querySelectorAll<HTMLElement>("[data-par]")];
    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      frames.push(
        requestAnimationFrame(() => {
          queued = false;
          const y = window.scrollY;
          if (hero && y < 1200) hero.style.transform = `translate3d(0, ${y * 0.22}px, 0)`;
          const h = window.innerHeight;
          for (const el of drifting) {
            const r = el.parentElement!.getBoundingClientRect();
            if (r.bottom < 0 || r.top > h) continue;
            const k = parseFloat(el.dataset.par ?? "0");
            el.style.transform = `translate3d(0, ${(r.top + r.height / 2 - h / 2) * -k}px, 0) scale(1.12)`;
          }
        }),
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      frames.forEach(cancelAnimationFrame);
    };
  }, []);
  return null;
}
