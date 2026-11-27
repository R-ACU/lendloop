"use client";

import { Check, X, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type ToastState = { text: string; Icon: LucideIcon; bad: boolean; id: number } | null;
type Show = (text: string, options?: { icon?: LucideIcon; bad?: boolean }) => void;

const ToastContext = createContext<Show>(() => {});

export function useToast(): Show {
  return useContext(ToastContext);
}

/** One short confirmation at a time, bottom centre, slides in and out. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback<Show>((text, options) => {
    setToast({ text, Icon: options?.icon ?? (options?.bad ? X : Check), bad: !!options?.bad, id: Date.now() });
    setOn(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 2600);
  }, []);

  const Icon = toast?.Icon ?? Check;
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={cn("toast", on && "on", toast?.bad && "bad")} role="status" aria-live="polite">
        <span className="icirc">
          <Icon className="lucide" aria-hidden />
        </span>
        <span>{toast?.text}</span>
      </div>
    </ToastContext.Provider>
  );
}
