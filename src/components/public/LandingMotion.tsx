"use client";

import { useEffect } from "react";
import { motionReduced } from "@/lib/motion";

function format(value: number, fmt: string | undefined): string {
  if (fmt === "money") return `$${value.toFixed(1)}M`;
  return Math.round(value).toLocaleString("en-US");
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Scroll motion of the landing page, cheap enough for weak laptops (transform and opacity only,
 * one rAF per scroll, IntersectionObserver decides what is worth updating):
 * - blocks below the fold (`.lp-rv`, `.lp-pop`) wait hidden and rise in once when they scroll
 *   into view. Everything on screen at hydration stays as it is, so text is never hidden on load
 *   and the page works without JavaScript. Numbers with `data-count` count up on the same trigger.
 * - hill layers between sections (`.lp-hz`) sink while a band scrolls in and settle in place;
 *   the footer landscape (`[data-land]`) rises layer by layer towards the end of the page.
 * - the hero photo and `[data-par]` photos drift slowly.
 * Layers get `will-change` only while their band is near the screen. Reduced motion: all off,
 * everything sits in its final place.
 */
export function LandingMotion() {
  useEffect(() => {
    if (motionReduced()) return;
    const root = document.querySelector<HTMLElement>(".landing");
    if (!root) return;
    const frames: number[] = [];

    // ---------------------------------------------------------------- reveal and count up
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
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          reveal.unobserve(el);
          el.classList.remove("lp-wait");
          el.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    const fold = window.innerHeight;
    for (const el of root.querySelectorAll<HTMLElement>(".lp-rv, .lp-pop")) {
      if (el.getBoundingClientRect().top < fold) continue;
      el.classList.add("lp-wait");
      el.querySelectorAll<HTMLElement>("[data-count]").forEach((c) => (c.textContent = format(0, c.dataset.fmt)));
      reveal.observe(el);
    }

    // ---------------------------------------------------------------- scroll-linked layers
    const near = new Set<HTMLElement>();
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) near.add(el);
          else near.delete(el);
          el.classList.toggle("is-near", e.isIntersecting);
        }
        queue();
      },
      { rootMargin: "120px 0px" },
    );
    const hero = root.querySelector<HTMLElement>(".lp-hero-bg");
    const land = root.querySelector<HTMLElement>(".lp-land");
    const observed = [...root.querySelectorAll<HTMLElement>(".lp-hz, [data-par]")];
    if (hero) observed.push(hero);
    if (land) observed.push(land);
    observed.forEach((el) => watch.observe(el));

    // Bands already on screen at hydration stay settled; moving them now would make them jump.
    const bands = [...root.querySelectorAll<HTMLElement>(".lp-hz")];
    const settled = new Set(bands.filter((el) => el.getBoundingClientRect().top < fold));
    const placeBand = (el: HTMLElement, vh: number, writes: [Element & ElementCSSInlineStyle, string][]) => {
      if (settled.has(el)) return;
      const r = el.getBoundingClientRect();
      const p = clamp((vh - r.top) / (vh * 0.75));
      const amp = parseFloat(el.dataset.amp ?? "0");
      for (const ly of el.querySelectorAll<SVGElement>(".lp-ly")) {
        writes.push([ly, `translate3d(0,${((1 - p) * parseFloat(ly.dataset.depth ?? "0") * amp).toFixed(1)}px,0)`]);
      }
    };

    const frame = (all = false) => {
      const vh = window.innerHeight;
      const y = window.scrollY;
      // Reads first, then writes, so the browser lays out once.
      const writes: [Element & ElementCSSInlineStyle, string][] = [];
      if (hero && near.has(hero)) writes.push([hero, `translate3d(0,${(y * 0.22).toFixed(1)}px,0)`]);
      for (const el of all ? bands : bands.filter((b) => near.has(b))) placeBand(el, vh, writes);
      for (const el of near) {
        if (!el.dataset.par) continue;
        const r = el.parentElement!.getBoundingClientRect();
        writes.push([el, `translate3d(0,${((r.top + r.height / 2 - vh / 2) * -parseFloat(el.dataset.par) - r.height * 0.08).toFixed(1)}px,0)`]);
      }
      if (land && near.has(land)) {
        const start = land.getBoundingClientRect().top + y - vh;
        const maxY = document.documentElement.scrollHeight - vh;
        const p = clamp((y - start) / Math.max(1, maxY - start));
        const span = land.clientHeight;
        for (const l of land.querySelectorAll<HTMLElement>("[data-land]")) {
          const off = ((1 - p) * parseFloat(l.dataset.land ?? "0") * span * 0.42).toFixed(1);
          writes.push([l, l.dataset.word !== undefined ? `translate3d(-50%,${off}px,0)` : `translate3d(0,${off}px,0)`]);
        }
      }
      for (const [el, t] of writes) el.style.transform = t;
    };
    let queued = false;
    function queue() {
      if (queued) return;
      queued = true;
      frames.push(
        requestAnimationFrame(() => {
          queued = false;
          frame();
        }),
      );
    }
    // Bands below the fold start sunk, so they rise when they come into view; the same after a
    // resize redrew them.
    frame(true);
    const onGeometry = () => frame(true);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("lp-geometry", onGeometry);
    return () => {
      reveal.disconnect();
      watch.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      window.removeEventListener("lp-geometry", onGeometry);
      frames.forEach(cancelAnimationFrame);
    };
  }, []);
  return null;
}
