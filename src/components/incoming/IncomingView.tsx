"use client";

import type { FunctionReturnType } from "convex/server";
import { BadgeCheck, Check, CheckCheck, History, Inbox, MessageCircle, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { Avatar } from "@/components/ui/Avatar";
import { Pill } from "@/components/ui/Pills";
import { Rise } from "@/components/ui/Rise";
import { Thumb } from "@/components/ui/Thumb";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { addDays, dayOfMonth, fmtStamp, rangeDays, weekday2 } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, motionReduced, useDelayed, useEnter, useFirstVisit } from "@/lib/motion";
import { useDecide } from "@/lib/mutations";
import { useAppQuery } from "@/lib/session";

type Pending = FunctionReturnType<typeof api.loans.incoming>[number];

export function IncomingView() {
  const first = useFirstVisit("incoming");
  return (
    <EntranceContext.Provider value={first}>
      <Incoming />
    </EntranceContext.Provider>
  );
}

function Incoming() {
  const incoming = useAppQuery(api.loans.incoming);
  const decided = useAppQuery(api.loans.recentlyDecided);
  const slow = useDelayed(incoming === undefined);
  const { approve, decline } = useDecide();
  const toast = useToast();
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const open = [...(incoming ?? [])].sort((a, b) => a.requestedAt - b.requestedAt);

  const decide = async (r: Pending, ok: boolean) => {
    setErrors((e) => ({ ...e, [r._id]: "" }));
    setLeaving((s) => new Set(s).add(r._id));
    await new Promise((res) => setTimeout(res, motionReduced() ? 0 : 320));
    try {
      await (ok ? approve : decline)({ loanId: r._id });
      toast(ok ? `Approved · ${r.borrower?.firstName ?? "Borrower"} notified` : "Declined", { icon: ok ? Check : X });
    } catch (e) {
      setErrors((x) => ({ ...x, [r._id]: errorMessage(e) }));
    } finally {
      setLeaving((s) => {
        const next = new Set(s);
        next.delete(r._id);
        return next;
      });
    }
  };

  return (
    <>
      <div className="page-h">
        <div className="grow">
          <div className="eyebrow">
            <Inbox className="lucide" aria-hidden />
            For your tools
          </div>
          <h1>
            Incoming {open.length ? <span className="count-pill big">{open.length}</span> : null}
          </h1>
        </div>
      </div>
      {incoming === undefined ? (
        slow ? <div className="sk" style={{ height: 260, borderRadius: 30 }} aria-busy="true" /> : null
      ) : open.length === 0 ? (
        <div className="card done-note">
          <span className="icirc sm">
            <CheckCheck className="lucide" aria-hidden />
          </span>
          All caught up
        </div>
      ) : (
        <div className="inc-grid">
          {open.map((r, i) => (
            <PendingCard key={r._id} r={r} delay={i * 60} leaving={leaving.has(r._id)} error={errors[r._id]} onDecide={(ok) => decide(r, ok)} />
          ))}
        </div>
      )}
      <Rise className="card" style={{ marginTop: 16 }} delay={120}>
        <div className="card-h">
          <span className="icirc">
            <History className="lucide" aria-hidden />
          </span>
          <h2>Decided</h2>
        </div>
        <div className="rows">
          {decided === undefined ? null : decided.length === 0 ? (
            <div className="done-note">No decisions yet</div>
          ) : (
            decided.map((d) => (
              <Link key={d._id} href={d.tool ? `/tools/${d.tool._id}` : "/incoming"} className="drow">
                <Thumb url={d.tool?.photoUrl} name={d.tool?.name ?? "Tool"} cat={d.tool?.category} />
                <span className="nm">
                  <Avatar member={d.borrower} size="sm" alt="" />
                  <span>
                    {d.borrower?.firstName} <small>· {d.tool?.name}</small>
                  </span>
                </span>
                <span className="dt">{fmtStamp(d.decidedAt)}</span>
                <Pill tone={d.status}>{d.status === "approved" ? "Approved" : "Declined"}</Pill>
              </Link>
            ))
          )}
        </div>
      </Rise>
    </>
  );
}

function PendingCard({
  r,
  delay,
  leaving,
  error,
  onDecide,
}: {
  r: Pending;
  delay: number;
  leaving: boolean;
  error?: string;
  onDecide: (ok: boolean) => void;
}) {
  const ref = useEnter<HTMLDivElement>("rise", delay);
  const router = useRouter();
  const days = rangeDays(r.startDate, r.endDate);
  const shown = Math.min(days, 4);
  return (
    <div ref={ref} className={cn("card pend", leaving && "gone2")}>
      <div className="top">
        {r.borrower ? (
          <Link href={`/members/${r.borrower._id}`} aria-label={r.borrower.firstName}>
            <Avatar member={r.borrower} size="lg" alt="" />
          </Link>
        ) : null}
        <div className="t">
          <b>
            {r.borrower?.firstName}
            {r.borrower?.trustedLender ? (
              <span className="trusted" data-tip="Trusted Lender">
                <BadgeCheck className="lucide" aria-label="Trusted Lender" />
              </span>
            ) : null}
          </b>
          <small>Asked {fmtStamp(r.requestedAt)}</small>
        </div>
        {r.expired ? <Pill tone="neutral">Expired</Pill> : r.conflict ? <Pill tone="overdue">Overlaps</Pill> : <Pill tone="pending">New</Pill>}
      </div>
      <div
        className="inner ask"
        role="link"
        tabIndex={0}
        onClick={() => r.tool && router.push(`/tools/${r.tool._id}`)}
        onKeyDown={(e) => e.key === "Enter" && r.tool && router.push(`/tools/${r.tool._id}`)}
      >
        <Thumb url={r.tool?.photoUrl} name={r.tool?.name ?? "Tool"} cat={r.tool?.category} size="lg" />
        <div className="t">
          <b>{r.tool?.name}</b>
          <small>
            {days} day{days === 1 ? "" : "s"}
          </small>
        </div>
        <div className="mini-cal" aria-label={`${r.startDate} to ${r.endDate}`}>
          {Array.from({ length: shown }, (_, i) => {
            const d = addDays(r.startDate, i);
            return (
              <span key={d} className="sel">
                {dayOfMonth(d)}
                <small>{weekday2(d)}</small>
              </span>
            );
          })}
          {days > shown ? <span className="more">+{days - shown}</span> : null}
        </div>
      </div>
      {r.note ? (
        <div className="note">
          <MessageCircle className="lucide" aria-hidden />
          {r.note}
        </div>
      ) : null}
      {error ? (
        <div className="err" role="alert">
          <TriangleAlert className="lucide" aria-hidden />
          {error}
        </div>
      ) : null}
      <div className="btns">
        <button type="button" className="btn btn-soft" onClick={() => onDecide(false)} disabled={leaving}>
          <X className="lucide" aria-hidden />
          Decline
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onDecide(true)} disabled={leaving || r.expired || r.conflict}>
          <Check className="lucide" aria-hidden />
          Approve
        </button>
      </div>
    </div>
  );
}

