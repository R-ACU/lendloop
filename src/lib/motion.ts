"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

export const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

export function motionReduced(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Whether entrance animations may run in this view: rising cards, counting numbers,
 * growing bars. A view plays them the first time it appears in this tab. Next keeps
 * recent pages alive and may rebuild them later; then they appear as they are,
 * because replaying the entrance would look like loading.
 */
export const EntranceContext = createContext(false);
const seenViews = new Set<string>();

export function useFirstVisit(key: string): boolean {
  const [first] = useState(() => !seenViews.has(key));
  useEffect(() => {
    seenViews.add(key);
  }, [key]);
  return first;
}

export function useEntrance(): boolean {
  return useContext(EntranceContext);
}

type Kind = "rise" | "grow" | "fade";
const FRAMES: Record<Kind, Keyframe[]> = {
  rise: [{ opacity: 0, transform: "translateY(12px) scale(0.99)" }, { opacity: 1, transform: "none" }],
  grow: [{ transform: "scaleX(0)" }, { transform: "none" }],
  fade: [{ opacity: 0 }, { opacity: 1 }],
};

/**
 * Runs an entrance once per element with the Web Animations API. CSS animations would
 * start over whenever React shows a kept-alive page again; this never repeats.
 */
export function useEnter<T extends HTMLElement>(kind: Kind = "rise", delayMs = 0, force = false) {
  const ref = useRef<T>(null);
  const started = useRef(false);
  const entrance = useEntrance();
  useLayoutEffect(() => {
    const el = ref.current;
    if (started.current || !el) return;
    started.current = true;
    if (!(entrance || force) || motionReduced()) return;
    el.animate(FRAMES[kind], { duration: kind === "grow" ? 750 : 450, delay: delayMs, easing: EASE, fill: "backwards" });
  }, [kind, delayMs, entrance, force]);
  return ref;
}

/** Counts up from 0 on the first appearance of a view, else shows the value at once. */
export function useCountUp(value: number, durationMs = 800): number {
  const entrance = useEntrance();
  const [run] = useState(() => entrance && !motionReduced());
  const [shown, setShown] = useState<number | null>(run ? 0 : null);
  const target = useRef(value);
  useEffect(() => {
    target.current = value;
  }, [value]);
  useEffect(() => {
    if (!run) return;
    const t0 = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / durationMs);
      setShown(p < 1 ? Math.round(target.current * (1 - Math.pow(1 - p, 3))) : null);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run, durationMs]);
  return shown ?? value;
}

/** Mount for an exit animation: `mounted` stays true until the close transition is over. */
export function usePresence(open: boolean, exitMs = 220) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  // Adjust state while rendering when `open` flips (no effect round trip).
  if (open && !mounted) setMounted(true);
  if (!open && visible) setVisible(false);
  useEffect(() => {
    if (open) {
      const f = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
      return () => cancelAnimationFrame(f);
    }
    const t = setTimeout(() => setMounted(false), motionReduced() ? 0 : exitMs);
    return () => clearTimeout(t);
  }, [open, exitMs]);
  return { mounted, visible };
}

/** True once `ms` have passed while `waiting` stays true: skeletons only when loading is noticeable. */
export function useDelayed(waiting: boolean, ms = 400): boolean {
  const [late, setLate] = useState(false);
  if (!waiting && late) setLate(false);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(t);
  }, [waiting, ms]);
  return waiting && late;
}

/** The last non-null value: keeps a closing sheet's content on screen while it animates out. */
export function useLastValue<T>(value: T | null): T | null {
  const [last, setLast] = useState<T | null>(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}
