"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useSlider } from "./useSlider";

export type SegItem<V extends string> = { value: V; label: ReactNode; icon?: ReactNode; extra?: ReactNode; ariaLabel?: string };

/**
 * Pill group with a sliding selection. The indicator is a sibling of the items (never
 * their background), so a hovered neighbour keeps its own 6 px gap to the selection.
 */
export function Segmented<V extends string>({
  items,
  value,
  onChange,
  className,
  label,
}: {
  items: SegItem<V>[];
  value: V | null;
  onChange: (value: V) => void;
  className?: string;
  label: string;
}) {
  const root = useSlider<HTMLDivElement>([value, items.length]);
  return (
    <div ref={root} className={cn("seg", className)} role="tablist" aria-label={label}>
      <span className="seg-ind" aria-hidden />
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={item.ariaLabel}
            className={cn("seg-item", active && "is-active")}
            onClick={() => onChange(item.value)}
          >
            {item.icon}
            {item.label}
            {item.extra}
          </button>
        );
      })}
    </div>
  );
}
