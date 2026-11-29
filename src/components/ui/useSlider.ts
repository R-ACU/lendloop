"use client";

import { useCallback, useLayoutEffect, useRef, type DependencyList } from "react";

/**
 * Sliding selection for a pill group: moves the `.seg-ind` sibling under the `.is-active`
 * item. First placement is instant, later changes glide; resizes and font loading re-place it.
 * Only the group and its items are observed, never the indicator: its own width animates during
 * a glide, and re-placing on that resize would snap it to the end after one frame.
 */
export function useSlider<T extends HTMLElement>(deps: DependencyList) {
  const root = useRef<T>(null);
  const placed = useRef(false);

  const place = useCallback((instant: boolean) => {
    const el = root.current;
    const bar = el?.querySelector<HTMLElement>(":scope > .seg-ind");
    if (!el || !bar) return;
    const active = el.querySelector<HTMLElement>(":scope > .seg-item.is-active");
    if (!active || !active.offsetWidth) {
      bar.style.opacity = "0";
      return;
    }
    if (instant) bar.style.transition = "none";
    bar.style.left = `${active.offsetLeft}px`;
    bar.style.top = `${active.offsetTop}px`;
    bar.style.width = `${active.offsetWidth}px`;
    bar.style.height = `${active.offsetHeight}px`;
    bar.style.opacity = "1";
    if (instant) {
      void bar.offsetWidth;
      bar.style.transition = "";
    }
  }, []);

  useLayoutEffect(() => {
    place(!placed.current);
    placed.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass what changes the active item
  }, deps);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => place(true));
    ro.observe(el);
    for (const item of Array.from(el.querySelectorAll(":scope > .seg-item"))) ro.observe(item);
    if (document.fonts) void document.fonts.ready.then(() => place(true));
    return () => ro.disconnect();
  }, [place]);

  return root;
}
