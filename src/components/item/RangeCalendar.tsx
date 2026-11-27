"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { addDays, MONTHS_LONG, parseIso, WEEKDAYS } from "@/lib/dates";
import { motionReduced } from "@/lib/motion";

export type Range = { start: string; end: string | null };
type Booking = { start: string; end: string };

export function isBooked(day: string, bookings: Booking[]): boolean {
  return bookings.some((b) => day >= b.start && day <= b.end);
}

/** Month calendar for picking a borrow range. Past and booked days can't be picked. */
export function RangeCalendar({
  today,
  bookings,
  range,
  onPick,
  monthsAhead = 3,
}: {
  today: string;
  bookings: Booking[];
  range: Range | null;
  onPick: (day: string) => void;
  monthsAhead?: number;
}) {
  const base = parseIso(today);
  const [offset, setOffset] = useState(0);
  const [swap, setSwap] = useState(false);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth() + offset;
  const first = new Date(Date.UTC(year, month, 1));
  const firstIso = first.toISOString().slice(0, 10);
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const title = MONTHS_LONG[first.getUTCMonth()] + (first.getUTCFullYear() !== base.getUTCFullYear() ? ` ${first.getUTCFullYear()}` : "");

  const go = (delta: number) => {
    const next = Math.min(monthsAhead, Math.max(0, offset + delta));
    if (next === offset) return;
    if (motionReduced()) {
      setOffset(next);
      return;
    }
    setSwap(true);
    setTimeout(() => {
      setOffset(next);
      setSwap(false);
    }, 150);
  };

  const end = range?.end ?? range?.start ?? null;
  return (
    <div>
      <div className="cal-h">
        <b aria-live="polite">{title}</b>
        <span className="navs">
          <button type="button" className="rbtn sm" onClick={() => go(-1)} disabled={offset === 0} aria-label="Previous month">
            <ChevronLeft className="lucide" aria-hidden />
          </button>
          <button type="button" className="rbtn sm" onClick={() => go(1)} disabled={offset === monthsAhead} aria-label="Next month">
            <ChevronRight className="lucide" aria-hidden />
          </button>
        </span>
      </div>
      <div className="legend">
        <span>Free</span>
        <span className="bk">Booked</span>
      </div>
      <div className={cn("cal-g", swap && "swap")} role="grid" aria-label={title}>
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="wd" aria-hidden>
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`o${i}`} className="cd ow" />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = addDays(firstIso, i);
          const past = day < today;
          const booked = isBooked(day, bookings);
          const inRange = !!range && !!end && day >= range.start && day <= end;
          const s = range?.start === day;
          const e = end === day;
          return (
            <span key={day} className={cn("cd", past && "past", booked && "booked", inRange && "in", s && "s", e && "e", day === today && "today")}>
              <button
                type="button"
                disabled={past || booked}
                data-tip={booked ? "Booked" : undefined}
                aria-label={`${day}${booked ? ", booked" : ""}${s ? ", start" : ""}${e && !s ? ", end" : ""}`}
                aria-pressed={inRange}
                onClick={() => onPick(day)}
              >
                {i + 1}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}
