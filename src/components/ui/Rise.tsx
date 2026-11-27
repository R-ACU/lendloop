"use client";

import type { CSSProperties, ElementType, ReactNode } from "react";
import { useEnter } from "@/lib/motion";

/** A block that rises in on the first appearance of its view (once, never replayed). */
export function Rise({
  as: Tag = "div",
  delay = 0,
  kind = "rise",
  className,
  style,
  children,
  ...rest
}: {
  as?: ElementType;
  delay?: number;
  kind?: "rise" | "grow" | "fade";
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
} & Record<string, unknown>) {
  const ref = useEnter<HTMLElement>(kind, delay);
  return (
    <Tag ref={ref} className={className} style={style} {...rest}>
      {children}
    </Tag>
  );
}
