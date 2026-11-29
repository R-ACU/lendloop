"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { MODE_KEY } from "@/lib/theme";
import { motionReduced } from "@/lib/motion";

/** Flips light and dark, stores the choice and cross-fades the page where the browser can. */
export function switchMode() {
  const root = document.documentElement;
    const next = root.classList.contains("dark") ? "light" : "dark";
  const apply = () => {
    root.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // No storage (private mode): the switch still works for this page.
    }
  };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (doc.startViewTransition && !motionReduced()) doc.startViewTransition(() => flushSync(apply));
  else apply();
}

/** Round light and dark button for pages without an account menu (landing, sign-in); the icon morphs. */
export function ThemeToggle() {
  return (
    <button type="button" className="ibtn" onClick={switchMode} data-tip="Theme" aria-label="Switch light or dark">
      <span className="theme-ico">
        <Moon className="lucide i-moon" aria-hidden />
        <Sun className="lucide i-sun" aria-hidden />
      </span>
    </button>
  );
}

/**
 * Keeps the dark class in sync after hydration: React's development remount can reset the
 * attributes of <html> that the head script set before the first paint.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    try {
      document.documentElement.classList.toggle("dark", localStorage.getItem(MODE_KEY) === "dark");
    } catch {
      // No storage: stay light.
    }
  }, []);
  return null;
}
