"use client";

import { CalendarRange, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Category } from "@/lib/categories";
import { fmtRange } from "@/lib/dates";
import { useLastValue } from "@/lib/motion";
import { Sheet } from "./Sheet";
import { Thumb } from "./Thumb";

export type SuccessInfo = {
  /** Display headline, lowercase with a full stop: "request sent." */
  title: string;
  line: string;
  tool: { name: string; photoUrl: string | null; category?: Category };
  startDate: string;
  endDate: string;
  /** Optional extra line under the dates, e.g. the pickup spot. */
  extra?: { Icon: LucideIcon; text: ReactNode } | null;
  primary: { label: string; href: string };
  secondary: string;
};

/**
 * Full-screen confirmation after a request or an approval: a lime disc springs in, the check is
 * drawn, then the headline, the tool and the dates. Reduced motion shows it at once.
 */
export function SuccessOverlay({ info: current, onClose }: { info: SuccessInfo | null; onClose: () => void }) {
  const info = useLastValue(current);
  return (
    <Sheet open={current !== null} onClose={onClose} label={info?.title.replace(/\.$/, "") ?? "Done"} className="ok-sheet" panelClassName="ok-panel">
      {info ? (
        <>
          <svg className="ok-check" viewBox="0 0 120 120" aria-hidden>
            <circle className="ok-disc" cx="60" cy="60" r="56" />
            <path className="ok-tick" d="M36 62 L53 79 L85 45" pathLength={1} />
          </svg>
          <h2 className="ok-title">{info.title}</h2>
          <p className="ok-line">{info.line}</p>
          <div className="ok-item">
            <Thumb url={info.tool.photoUrl} name={info.tool.name} cat={info.tool.category} size="lg" />
            <span className="t">
              <b>{info.tool.name}</b>
              <small>
                <CalendarRange className="lucide" aria-hidden />
                {fmtRange(info.startDate, info.endDate)}
              </small>
              {info.extra ? (
                <small>
                  <info.extra.Icon className="lucide" aria-hidden />
                  {info.extra.text}
                </small>
              ) : null}
            </span>
          </div>
          <div className="ok-actions">
            <button type="button" className="btn btn-soft btn-lg" onClick={onClose}>
              {info.secondary}
            </button>
            <Link href={info.primary.href} className="btn btn-primary btn-lg" data-autofocus onClick={onClose}>
              {info.primary.label}
            </Link>
          </div>
        </>
      ) : null}
    </Sheet>
  );
}
