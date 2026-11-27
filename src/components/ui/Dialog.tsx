"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { usePresence } from "@/lib/motion";

/**
 * Modal surface with an animated overlay. Escape and a click on the backdrop close it;
 * focus moves in on open and back on close.
 */
export function Modal({
  open,
  onClose,
  label,
  children,
  center = true,
  panelClassName = "dialog",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  center?: boolean;
  panelClassName?: string;
}) {
  const { mounted, visible } = usePresence(open);
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    const t = setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>("button, input, textarea");
      target?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      (returnTo.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onClose]);

  if (!mounted) return null;
  return createPortal(
    <div className={cn("overlay", center && "center", visible && "open")} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} className={panelClassName} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  icon,
  confirmLabel,
  busy,
  error,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  icon: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  error?: string | null;
  children?: ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} label={title}>
      <div className="dlg-top">
        <span className="icirc red">{icon}</span>
        <h2>{title}</h2>
      </div>
      {children}
      {error ? <div className="err" role="alert">{error}</div> : null}
      <div className="dlg-actions">
        <button type="button" className="btn btn-soft" onClick={onClose} data-autofocus>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
