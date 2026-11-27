"use client";

import { useEffect, useRef } from "react";

/**
 * One tooltip for the whole app: any element with `data-tip` shows it on hover or keyboard
 * focus. Short labels only (icon buttons, avatars, booked days).
 */
export function GlobalTooltip() {
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tip.current;
    if (!el) return;
    let current: HTMLElement | null = null;
    const show = (target: HTMLElement) => {
      current = target;
      el.textContent = target.dataset.tip ?? "";
      const r = target.getBoundingClientRect();
      const x = Math.min(window.innerWidth - 12, Math.max(12, r.left + r.width / 2));
      el.style.left = `${x}px`;
      el.style.top = `${Math.max(8, r.top - 38)}px`;
      el.classList.add("on");
    };
    const hide = () => {
      current = null;
      el.classList.remove("on");
    };
    const over = (e: Event) => {
      const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-tip]");
      if (t && t.dataset.tip) {
        if (t !== current) show(t);
      } else if (current) hide();
    };
    const focus = (e: FocusEvent) => {
      const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-tip]");
      if (t && t.matches(":focus-visible") && t.dataset.tip) show(t);
    };
    document.addEventListener("mouseover", over);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("pointerdown", hide);
    return () => {
      document.removeEventListener("mouseover", over);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("pointerdown", hide);
    };
  }, []);
  return <div ref={tip} className="tip" role="tooltip" aria-hidden />;
}
