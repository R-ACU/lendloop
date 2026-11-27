"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Option<V extends string> = { value: V; label: string; icon?: ReactNode };

/**
 * Custom dropdown (button + listbox), never a native <select>: the open list is styled too.
 * Keyboard: Enter, Space or ArrowDown opens; arrows move; Enter selects; Escape or a click outside closes.
 */
export function Dropdown<V extends string>({
  options,
  value,
  onChange,
  placeholder = "Choose",
  variant = "pill",
  align = "right",
  label,
  leading,
  invalid,
  id,
}: {
  options: Option<V>[];
  value: V | null;
  onChange: (value: V) => void;
  placeholder?: string;
  variant?: "pill" | "field";
  align?: "left" | "right";
  label: string;
  leading?: ReactNode;
  invalid?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, cursor]);

  const openList = () => {
    setCursor(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (index: number) => {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => (c + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => (c - 1 + options.length) % options.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setCursor(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setCursor(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(cursor);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={root} className={cn("dd", open && "open")}>
      <button
        id={id}
        type="button"
        role="combobox"
        className={cn("pill-dd", variant === "field" && "field", invalid && "invalid")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={label}
        aria-activedescendant={open ? `${listId}-${cursor}` : undefined}
        aria-invalid={invalid || undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
      >
        <span className={cn(!current && variant === "field" && "muted")} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          {leading}
          {current?.icon}
          {current?.label ?? placeholder}
        </span>
        <ChevronDown className="lucide chev" aria-hidden />
      </button>
      <ul ref={list} id={listId} className={cn("menu", align === "left" && "left")} role="listbox" aria-label={label}>
        {options.map((option, index) => (
          <li
            key={option.value}
            id={`${listId}-${index}`}
            data-index={index}
            role="option"
            aria-selected={option.value === value}
            className={cn(open && index === cursor && "kb")}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setCursor(index)}
            onClick={() => pick(index)}
          >
            {option.icon}
            {option.label}
            <Check className="lucide tick" aria-hidden />
          </li>
        ))}
      </ul>
    </div>
  );
}
