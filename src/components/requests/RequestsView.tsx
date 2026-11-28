"use client";

/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs */
import type { FunctionReturnType } from "convex/server";
import { BadgeCheck, CalendarRange, ChevronRight, HandHelping, LayoutGrid, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createElement, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar } from "@/components/ui/Avatar";
import { CountUp } from "@/components/ui/CountUp";
import { PhasePill } from "@/components/ui/Pills";
import { Rise } from "@/components/ui/Rise";
import { Segmented } from "@/components/ui/Segmented";
import { Pickup } from "@/components/ui/Pickup";
import { Thumb } from "@/components/ui/Thumb";
import { useToast } from "@/components/ui/Toast";
import { describeActivity } from "@/lib/activity";
import { spotIcon, spotName } from "@/lib/handover";
import { category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { addDays, dayOfMonth, daysBetween, fmtDay, fmtRange, mondayOf, todayIso } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, motionReduced, useDelayed, useEnter, useEntrance, useFirstVisit } from "@/lib/motion";
import { useCancelRequest } from "@/lib/mutations";
import { useAppQuery } from "@/lib/session";

type Req = FunctionReturnType<typeof api.loans.myRequests>[number];
type Tab = "all" | "open" | "past";

const OPEN = new Set(["pending", "upcoming", "active", "overdue"]);

export function RequestsView() {
  const first = useFirstVisit("requests");
  return (
    <EntranceContext.Provider value={first}>
      <Requests />
    </EntranceContext.Provider>
  );
}

function Requests() {
  const requests = useAppQuery(api.loans.myRequests);
  const slow = useDelayed(requests === undefined);
  return (
    <>
      <div className="page-h">
        <div className="grow">
          <div className="eyebrow">
            <HandHelping className="lucide" aria-hidden />
            As borrower
          </div>
          <h1>My requests</h1>
        </div>
      </div>
      {requests === undefined ? (
        slow ? <div className="sk" style={{ height: 300, borderRadius: 30 }} aria-busy="true" /> : null
      ) : (
        <>
          <div className="rq-top">
            <NowCard requests={requests} />
            <Gantt requests={requests} />
          </div>
          <AllRequests requests={requests} />
        </>
      )}
    </>
  );
}

function NowCard({ requests }: { requests: Req[] }) {
  const today = todayIso();
  const now =
    requests.find((r) => r.phase === "overdue") ??
    requests.find((r) => r.phase === "active") ??
    [...requests].filter((r) => r.phase === "upcoming").sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const ring = useRef<SVGCircleElement>(null);
  const entrance = useEntrance();

  const total = now ? Math.max(1, daysBetween(now.startDate, now.endDate) + 1) : 1;
  const left = now ? (now.phase === "upcoming" ? daysBetween(today, now.startDate) : Math.max(0, daysBetween(today, now.endDate) + 1)) : 0;
  const share = now?.phase === "overdue" ? 1 : now?.phase === "upcoming" ? 0.08 : Math.min(1, Math.max(0.05, (total - left) / total));
  const offset = 201 * (1 - share);

  useEffect(() => {
    const el = ring.current;
    if (!el) return;
    if (!entrance || motionReduced()) {
      el.style.strokeDashoffset = String(offset);
      return;
    }
    const t = setTimeout(() => (el.style.strokeDashoffset = String(offset)), 120);
    return () => clearTimeout(t);
  }, [offset, entrance]);

  if (!now) {
    return (
      <Rise className="card now empty-now">
        <span className="icirc">
          <HandHelping className="lucide" aria-hidden />
        </span>
        <b style={{ color: "var(--text)", fontWeight: 500 }}>Nothing borrowed right now</b>
        <Link href="/browse" className="btn btn-soft">
          <LayoutGrid className="lucide" aria-hidden />
          Browse
        </Link>
      </Rise>
    );
  }
  const c = now.tool ? category(now.tool.category) : null;
  return (
    <Rise className="card now">
      <Link href={now.tool ? `/tools/${now.tool._id}` : "/browse"} className="photo" aria-label={now.tool?.name}>
        {now.tool?.photoUrl ? (
          <img src={now.tool.photoUrl} alt="" />
        ) : c ? (
          <span className="ph-empty">
            <c.Icon className="lucide" style={{ width: 48, height: 48 }} aria-hidden />
          </span>
        ) : null}
      </Link>
      <div className="body">
        <div>
          {now.phase === "overdue" ? (
            <span className="pill p-overdue">Overdue</span>
          ) : now.phase === "upcoming" ? (
            <span className="pill p-approved">Approved</span>
          ) : (
            <span className="pill p-active">Borrowing</span>
          )}
        </div>
        <h2>{now.tool?.name}</h2>
        {now.owner ? (
          <Link href={`/members/${now.owner._id}`} className="who">
            <Avatar member={now.owner} size="sm" alt="" />
            {now.owner.firstName}
            {now.owner.trustedLender ? (
              <span className="trusted" data-tip="Trusted Lender">
                <BadgeCheck className="lucide" aria-label="Trusted Lender" />
              </span>
            ) : null}
          </Link>
        ) : null}
        <div className={cn("ring", now.phase === "overdue" && "red")}>
          <svg className="r" viewBox="0 0 78 78" aria-hidden>
            <circle className="bgc" cx="39" cy="39" r="32" />
            <circle ref={ring} className="fg" cx="39" cy="39" r="32" style={{ strokeDashoffset: 201 }} />
          </svg>
          <div>
            <CountUp className="num" value={now.phase === "overdue" ? Math.max(1, daysBetween(now.endDate, today)) : left} />
            <small>
              {now.phase === "overdue"
                ? `days late · due ${fmtDay(now.endDate)}`
                : now.phase === "upcoming"
                  ? `days to go · ${fmtDay(now.startDate)}`
                  : `days left · ${fmtDay(now.endDate)}`}
            </small>
          </div>
        </div>
        {now.handover ? <Pickup handover={now.handover} ownerName={now.owner?.firstName ?? null} as="borrower" /> : null}
        {now.activity[0] ? <small className="muted">{describeActivity(now.activity[0]).sentence}</small> : null}
      </div>
    </Rise>
  );
}

function Gantt({ requests }: { requests: Req[] }) {
  const today = todayIso();
  const start = mondayOf(today);
  const N = 14;
  const end = addDays(start, N - 1);
  const rows = requests
    .filter((r) => (r.phase === "active" || r.phase === "overdue" || r.phase === "upcoming" || r.phase === "pending") && r.endDate >= start && r.startDate <= end)
    .slice(0, 4);
  const todayLeft = ((daysBetween(start, today) + 0.5) / N) * 100;
  return (
    <Rise className="card gantt" delay={60}>
      <div className="card-h">
        <span className="icirc">
          <CalendarRange className="lucide" aria-hidden />
        </span>
        <h2>Next two weeks</h2>
      </div>
      <div className="g-grid">
        <span />
        <div className="g-days" aria-hidden>
          {Array.from({ length: N }, (_, i) => {
            const d = addDays(start, i);
            return (
              <span key={d} className={d === today ? "today" : ""}>
                {dayOfMonth(d)}
              </span>
            );
          })}
        </div>
        {rows.length === 0 ? <div className="g-empty">No plans in these two weeks</div> : null}
        {rows.map((r, i) => {
          const from = r.startDate < start ? start : r.startDate;
          const to = r.endDate > end ? end : r.endDate;
          const left = (daysBetween(start, from) / N) * 100;
          const width = ((daysBetween(from, to) + 1) / N) * 100;
          return <GanttRow key={r._id} r={r} left={left} width={width} todayLeft={todayLeft} delay={100 + i * 80} />;
        })}
      </div>
    </Rise>
  );
}

function GanttRow({ r, left, width, todayLeft, delay }: { r: Req; left: number; width: number; todayLeft: number; delay: number }) {
  const bar = useEnter<HTMLAnchorElement>("grow", delay);
  const tone = r.phase === "upcoming" ? "approved" : r.phase;
  return (
    <>
      <div className="g-label">
        <Thumb url={r.tool?.photoUrl} name={r.tool?.name ?? "Tool"} cat={r.tool?.category} size="sm" />
      </div>
      <div className="g-wrap">
        <div className="g-track">
          <Link
            ref={bar}
            href={r.tool ? `/tools/${r.tool._id}` : "/requests"}
            className={cn("g-bar", tone)}
            style={{ left: `${left}%`, width: `${width}%` }}
            data-tip={`${r.tool?.name ?? "Tool"} · ${fmtRange(r.startDate, r.endDate)}`}
          >
            {r.tool?.name}
          </Link>
        </div>
        <span className="g-today" style={{ left: `${todayLeft}%` }} />
      </div>
    </>
  );
}

function AllRequests({ requests }: { requests: Req[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [shown, setShown] = useState<Tab>("all");
  const [fading, setFading] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const cancel = useCancelRequest();
  const toast = useToast();
  const router = useRouter();

  const change = (next: Tab) => {
    setTab(next);
    if (motionReduced()) {
      setShown(next);
      return;
    }
    setFading(true);
    setTimeout(() => {
      setShown(next);
      setFading(false);
    }, 140);
  };

  const list = requests.filter((r) => (shown === "open" ? OPEN.has(r.phase) : shown === "past" ? !OPEN.has(r.phase) : true));

  const doCancel = async (loanId: Id<"loans">) => {
    setLeaving(loanId);
    try {
      await cancel({ loanId });
      toast("Request cancelled", { icon: X });
    } catch (e) {
      toast(errorMessage(e), { bad: true });
    } finally {
      setLeaving(null);
    }
  };

  return (
    <Rise className="card" style={{ marginTop: 16 }} delay={100}>
      <div className="card-h">
        <h2>All requests</h2>
        <Segmented<Tab>
          label="Filter requests"
          className="on-inner soft"
          value={tab}
          onChange={change}
          items={[
            { value: "all", label: "All" },
            { value: "open", label: "Open" },
            { value: "past", label: "Past" },
          ]}
        />
      </div>
      <div className={cn("rows", fading && "fading")}>
        {list.length === 0 ? (
          <div className="done-note">{shown === "past" ? "Nothing finished yet" : "No requests yet"}</div>
        ) : (
          list.map((r) => (
            <div
              key={r._id}
              className={cn("row", leaving === r._id && "leaving")}
              role="link"
              tabIndex={0}
              aria-label={`${r.tool?.name ?? "Tool"}, ${fmtRange(r.startDate, r.endDate)}`}
              onClick={() => r.tool && router.push(`/tools/${r.tool._id}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.target === e.currentTarget && r.tool) router.push(`/tools/${r.tool._id}`);
              }}
            >
              <Thumb url={r.tool?.photoUrl} name={r.tool?.name ?? "Tool"} cat={r.tool?.category} />
              <span className="nm">
                {r.tool?.name ?? "Removed tool"}
                {r.handover ? <SpotChip r={r} /> : null}
              </span>
              <span className="who owner-c">
                <Avatar member={r.owner} size="sm" alt="" />
                {r.owner?.firstName}
                {r.owner?.trustedLender ? (
                  <span className="trusted">
                    <BadgeCheck className="lucide" aria-label="Trusted Lender" />
                  </span>
                ) : null}
              </span>
              <span className="dt">
                <CalendarRange className="lucide" aria-hidden />
                {fmtRange(r.startDate, r.endDate)}
              </span>
              <PhasePill phase={r.phase} endDate={r.endDate} />
              <span className="end">
                {r.status === "pending" ? (
                  <button
                    type="button"
                    className="rbtn sm danger"
                    data-tip="Cancel request"
                    aria-label={`Cancel request for ${r.tool?.name ?? "tool"}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void doCancel(r._id);
                    }}
                  >
                    <X className="lucide" aria-hidden />
                  </button>
                ) : (
                  <ChevronRight className="lucide chevr" aria-hidden />
                )}
              </span>
            </div>
          ))
        )}
      </div>
    </Rise>
  );
}

/** Where an approved loan is picked up, as a small chip in the list; the full note is on the item page. */
function SpotChip({ r }: { r: Req }) {
  if (!r.handover) return null;
  const name = spotName(r.handover, r.owner?.firstName ?? null);
  return (
    <span className="spot-chip" data-tip={`Pick up at ${name}${r.handover.time ? ` · ${r.handover.time}` : ""}`}>
      {createElement(spotIcon(r.handover.spot), { className: "lucide", "aria-hidden": true })}
      {name}
    </span>
  );
}
