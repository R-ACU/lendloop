"use client";

import { AlarmClock, Check, Workflow } from "lucide-react";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar, type AvatarMember } from "@/components/ui/Avatar";
import { PhasePill, type LoanPhase } from "@/components/ui/Pills";
import { Pickup } from "@/components/ui/Pickup";
import { Thumb } from "@/components/ui/Thumb";
import { chronological, describeActivity, hasFailure, type Activity } from "@/lib/activity";
import type { Category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import type { HandoverView } from "@/lib/handover";
import { addDays, daysBetween, fmtDay, todayIso } from "@/lib/dates";
import { useEnter } from "@/lib/motion";

export type LoanCardData = {
  _id: Id<"loans">;
  phase: LoanPhase;
  startDate: string;
  endDate: string;
  daysOverdue: number;
  borrower: (AvatarMember & { _id: Id<"users"> }) | null;
  activity: Activity[];
  handover?: HandoverView | null;
};

/** A loan of one of my tools: who has it, a time track, Mark returned and what the automation did. */
export function LoanCard({
  tool,
  loan,
  delay,
  onReturn,
  returning,
}: {
  tool: { name: string; photoUrl: string | null; category: Category };
  loan: LoanCardData;
  delay: number;
  onReturn: () => void;
  returning: boolean;
}) {
  const ref = useEnter<HTMLDivElement>("rise", delay);
  const today = todayIso();
  const span = Math.max(1, daysBetween(loan.startDate, loan.endDate));
  const elapsed = daysBetween(loan.startDate, today);
  const total = Math.max(span, elapsed);
  const knob = Math.min(100, Math.max(0, (elapsed / total) * 100));
  const due = (span / total) * 100;
  const overdue = loan.phase === "overdue";
  const upcoming = loan.phase === "upcoming";

  return (
    <div ref={ref} className={cn("card loan", returning && "returned")}>
      <div className="top">
        <Thumb url={tool.photoUrl} name={tool.name} cat={tool.category} size="lg" />
        <div className="t">
          <b>{tool.name}</b>
          <small>
            <Avatar member={loan.borrower} size="xs" alt="" />
            {loan.borrower?.firstName}
            <span className="since">
              <span style={{ opacity: 0.5 }}>·</span> {upcoming ? "from" : "since"} {fmtDay(loan.startDate)}
            </span>
          </small>
        </div>
        {upcoming ? (
          <span className="pill p-upcoming">Starts {fmtDay(loan.startDate)}</span>
        ) : (
          <PhasePill phase={loan.phase} endDate={loan.endDate} daysOverdue={loan.daysOverdue} />
        )}
        <button type="button" className="btn btn-soft" onClick={onReturn} disabled={returning}>
          <Check className="lucide" aria-hidden />
          {returning ? "Returned" : "Mark returned"}
        </button>
      </div>
      {upcoming ? null : (
        <div>
          <Track overdue={overdue} knob={knob} due={due} />
          <div className="track-l">
            <span>{fmtDay(loan.startDate)}</span>
            {overdue ? (
              <>
                <b className="red mid" style={{ left: `${due}%` }}>
                  Due {fmtDay(loan.endDate)}
                </b>
                <b className="tdy">Today</b>
              </>
            ) : (
              <>
                {knob > 12 && knob < 80 ? (
                  <b className="mid" style={{ left: `${knob}%` }}>
                    Today
                  </b>
                ) : null}
                <span>Due {fmtDay(loan.endDate)}</span>
              </>
            )}
          </div>
        </div>
      )}
      {loan.handover ? <Pickup handover={loan.handover} ownerName={null} as="owner" /> : null}
      <Automation loan={loan} />
    </div>
  );
}

function Track({ overdue, knob, due }: { overdue: boolean; knob: number; due: number }) {
  const fill = useEnter<HTMLSpanElement>("grow", 120);
  const red = useEnter<HTMLSpanElement>("grow", 500);
  return (
    <div className="track" aria-hidden>
      {overdue ? (
        <>
          <span ref={fill} className="fill" style={{ width: `${due}%` }} />
          <span ref={red} className="fill red" style={{ left: `${due}%`, width: `${100 - due}%` }} />
        </>
      ) : (
        <span ref={fill} className="fill" style={{ width: `${knob}%` }} />
      )}
      <span className="knob" style={{ left: `${knob}%` }} />
    </div>
  );
}

/** What n8n did for this loan, oldest to newest, plus the next scheduled reminder. */
function Automation({ loan }: { loan: LoanCardData }) {
  const events = chronological(loan.activity).slice(-4);
  const failed = hasFailure(loan.activity);
  const latest = loan.activity[0];
  const next =
    loan.phase === "overdue"
      ? { label: "Next reminder", when: "Tomorrow 8:00" }
      : loan.phase === "active"
        ? { label: "Reminder if late", when: fmtDay(addDays(loan.endDate, 1)) }
        : null;
  const steps = events.length + (next ? 1 : 0);
  const retries = loan.activity.filter((a) => a.kind === "delivery_failed").length;
  return (
    <div className="inner auto">
      <div className="auto-h">
        <Workflow className="lucide" aria-hidden />
        <span>Automation{latest ? <> · {describeActivity(latest).sentence}</> : null}</span>
        <span className="grow" />
        {failed ? (
          <span className="pill p-overdue sm">
            {retries ? `${retries} ${retries === 1 ? "retry" : "retries"}` : "Failed"}
          </span>
        ) : (
          <span className="pill p-approved sm">On track</span>
        )}
      </div>
      {steps ? (
        <div className="flow" style={{ ["--n" as string]: steps }}>
          {events.map((a, i) => {
            const d = describeActivity(a);
            return (
              <Step key={`${a.kind}:${a.at}:${i}`} delay={150 + i * 60} tone={d.tone} icon={<d.Icon className="lucide" aria-hidden />} label={d.label} when={d.when} />
            );
          })}
          {next ? (
            <Step delay={150 + events.length * 60} tone="sched" icon={<AlarmClock className="lucide" aria-hidden />} label={next.label} when={next.when} />
          ) : null}
        </div>
      ) : (
        <span className="muted" style={{ fontSize: 13, paddingLeft: 4 }}>
          No automation yet
        </span>
      )}
    </div>
  );
}

function Step({ delay, tone, icon, label, when }: { delay: number; tone: string; icon: React.ReactNode; label: string; when: string }) {
  const ref = useEnter<HTMLDivElement>("rise", delay);
  return (
    <div ref={ref} className={cn("ev", tone)}>
      <span className="ei">{icon}</span>
      <span>{label}</span>
      <small>{when}</small>
    </div>
  );
}
