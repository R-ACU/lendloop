"use client";

import { useCallback, useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { usePresence } from "@/lib/motion";

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Centred sheet on a native modal <dialog>: the browser puts it in the top layer and makes the
 * page behind it inert, so no script injects styles (fits a strict CSP, unlike Radix dialogs).
 * Backdrop dims and blurs; Escape and a click outside close it; Tab stays inside; focus goes
 * back to where it was. The open and close motion is CSS and switches off for reduced motion.
 */
export function Sheet({
  open,
  onClose,
  label,
  className,
  panelClassName,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  className?: string;
  panelClassName?: string;
  children: ReactNode;
}) {
  const { mounted, visible } = usePresence(open, 260);
  if (!mounted) return null;
  return (
    <SheetDialog visible={visible} onClose={onClose} label={label} className={className} panelClassName={panelClassName}>
      {children}
    </SheetDialog>
  );
}

function SheetDialog({
  visible,
  onClose,
  label,
  className,
  panelClassName,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  label: string;
  className?: string;
  panelClassName?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const returnTo = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    // A marked control, else the panel itself (no focus ring on a button nobody chose).
    const target = dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog.querySelector<HTMLElement>(".sheet-panel");
    target?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, []);

  // Tab and Shift+Tab wrap inside the sheet instead of leaving for the browser's own UI.
  const onKeyDown = useCallback((e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== "Tab") return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  return (
    <dialog
      ref={ref}
      className={cn("sheet", visible && "in", className)}
      aria-label={label}
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        // Escape: animate out instead of the browser closing at once.
        e.preventDefault();
        close.current();
      }}
    >
      <div className="sheet-bg" aria-hidden onClick={() => close.current()} />
      <div className={cn("sheet-panel", panelClassName)} tabIndex={-1}>
        {children}
      </div>
    </dialog>
  );
}
