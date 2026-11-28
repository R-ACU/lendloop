"use client";

/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs */
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarPlus,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  HandHelping,
  Images,
  Inbox,
  MousePointerClick,
  Package,
  Pencil,
  Repeat2,
  Send,
  ShieldCheck,
  Sparkles,
  Text,
  Trees,
  TriangleAlert,
  BadgeCheck,
  Footprints,
  Map as MapIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar } from "@/components/ui/Avatar";
import { CountUp } from "@/components/ui/CountUp";
import { AvailabilityPill, PhasePill, PhotoPill } from "@/components/ui/Pills";
import { Rise } from "@/components/ui/Rise";
import { useToast } from "@/components/ui/Toast";
import { category, condition } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { addDays, ago, fmtDay, fmtRange, MONTHS_LONG, rangeDays, todayIso } from "@/lib/dates";
import { describeActivity } from "@/lib/activity";
import { area, walkMinutes } from "@/lib/areas";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, useDelayed, useFirstVisit } from "@/lib/motion";
import { useCancelRequest } from "@/lib/mutations";
import { useAppQuery, useSession } from "@/lib/session";
import { AreaMap } from "./AreaMap";
import { isBooked, RangeCalendar, type Range } from "./RangeCalendar";

const MAX_DAYS = 30;

export function ItemView() {
  const params = useParams<{ id: string }>();
  const toolId = params.id as Id<"tools">;
  const first = useFirstVisit(`tool:${toolId}`);
  return (
    <EntranceContext.Provider value={first}>
      <Item key={toolId} toolId={toolId} />
    </EntranceContext.Provider>
  );
}

function Item({ toolId }: { toolId: Id<"tools"> }) {
  const tool = useAppQuery(api.tools.get, { toolId });
  const slow = useDelayed(tool === undefined);

  if (tool === undefined) {
    return slow ? (
      <div className="ilay" aria-busy="true" style={{ marginTop: 74 }}>
        <div className="sk" style={{ aspectRatio: "4 / 3", borderRadius: 30 }} />
        <div className="sk" style={{ height: 420, borderRadius: 30 }} />
      </div>
    ) : null;
  }
  if (tool === null) {
    return (
      <div className="card state-card" style={{ marginTop: 24 }}>
        <span className="icirc">
          <Package className="lucide" aria-hidden />
        </span>
        <b>This tool is no longer listed</b>
        <Link href="/browse" className="btn btn-soft">
          <ArrowLeft className="lucide" aria-hidden />
          Browse
        </Link>
      </div>
    );
  }
  return <ItemPage tool={tool} />;
}

type Tool = NonNullable<FunctionReturnType<typeof api.tools.get>>;

function ItemPage({ tool }: { tool: Tool }) {
  const c = category(tool.category);
  const cond = condition(tool.condition);
  const owner = tool.owner;
  const ownerName = tool.isMine ? "You" : (owner?.firstName ?? "Neighbour");
  const profile = useAppQuery(api.users.profile, owner ? { userId: owner._id } : "skip");
  const more = (profile?.tools ?? []).filter((t) => t._id !== tool._id).slice(0, 4);
  const listed = new Date(tool.listedAt);

  return (
    <>
      <div className="crumbs">
        <Link href="/browse" className="back">
          <span className="icirc">
            <ArrowLeft className="lucide" aria-hidden />
          </span>
          Browse
        </Link>
        <ChevronRight className="lucide" aria-hidden />
        <span>{c.label}</span>
      </div>
      <div className="ilay">
        <div className="ileft">
          <Gallery tool={tool} />
          <div className="about">
            <Rise className="card" delay={60}>
              <div className="card-h">
                <span className="icirc">
                  <Text className="lucide" aria-hidden />
                </span>
                <h2>About</h2>
              </div>
              <p className="desc">{tool.description || "No description yet."}</p>
            </Rise>
            <Rise className="card" delay={100}>
              <div className="facts">
                <div className="inner fact">
                  <span className="lab">
                    <Sparkles className="lucide" aria-hidden />
                    Condition
                  </span>
                  <span className="val">{cond.label}</span>
                  <span className="cond" aria-hidden>
                    {[1, 2, 3, 4].map((n) => (
                      <i key={n} className={n <= cond.rank ? "on" : ""} />
                    ))}
                  </span>
                </div>
                <div className="inner fact">
                  <span className="lab">
                    <c.Icon className="lucide" aria-hidden />
                    Category
                  </span>
                  <span className="val">{c.label}</span>
                </div>
                <div className="inner fact">
                  <span className="lab">
                    <Repeat2 className="lucide" aria-hidden />
                    Lent
                  </span>
                  <span className="val">
                    <CountUp className="big num" value={tool.timesLent} />
                    {tool.timesLent === 1 ? "time" : "times"}
                  </span>
                </div>
                <div className="inner fact">
                  <span className="lab">
                    <CalendarPlus className="lucide" aria-hidden />
                    Listed
                  </span>
                  <span className="val">
                    {MONTHS_LONG[listed.getUTCMonth()].slice(0, 3)} {listed.getUTCFullYear()}
                  </span>
                </div>
              </div>
            </Rise>
          </div>
          <AreaCard tool={tool} ownerName={ownerName} />
          {more.length ? (
            <Rise className="card" delay={140}>
              <div className="card-h">
                <Avatar member={owner} size="md" alt="" />
                <h2>More from {tool.isMine ? "you" : ownerName}</h2>
                <Link href={tool.isMine ? "/me" : `/members/${owner?._id}`} className="rbtn" data-tip={tool.isMine ? "Your page" : `${ownerName}'s page`} aria-label={`${ownerName}'s page`}>
                  <ArrowUpRight className="lucide" aria-hidden />
                </Link>
              </div>
              <div className="more">
                {more.map((m) => {
                  const mc = category(m.category);
                  return (
                    <Link key={m._id} href={`/tools/${m._id}`} className="mtile">
                      <div className="photo">
                        {m.photoUrl ? (
                          <img src={m.photoUrl} alt="" loading="lazy" />
                        ) : (
                          <span className="ph-empty">
                            <mc.Icon className="lucide" aria-hidden />
                          </span>
                        )}
                        <PhotoPill availability={m.availability} />
                      </div>
                      <b>{m.name}</b>
                    </Link>
                  );
                })}
              </div>
            </Rise>
          ) : null}
        </div>
        <aside className="ipanel">
          <Rise className="card" delay={50}>
            <div className="imeta">
              <AvailabilityPill availability={tool.availability} />
              <span className="chip">
                <c.Icon className="lucide" aria-hidden />
                {c.label}
              </span>
            </div>
            <h1 className="ititle">{tool.name}</h1>
            {owner ? (
              <Link href={tool.isMine ? "/me" : `/members/${owner._id}`} className="inner lcard2">
                <Avatar member={owner} size="lg" alt="" />
                <span className="t">
                  <b>
                    {ownerName}
                    {owner.trustedLender ? (
                      <span className="badge-t">
                        <BadgeCheck className="lucide" aria-hidden />
                        Trusted Lender
                      </span>
                    ) : null}
                  </b>
                  <small>
                    <Repeat2 className="lucide" aria-hidden />
                    Lent {owner.lentCount} time{owner.lentCount === 1 ? "" : "s"}
                    <span style={{ opacity: 0.5 }}>·</span>
                    <Trees className="lucide" aria-hidden />
                    {owner.area ? area(owner.area).label : owner.neighbourhood}
                  </small>
                </span>
                <span className="rbtn sm" aria-hidden>
                  <ArrowUpRight className="lucide" />
                </span>
              </Link>
            ) : null}
          </Rise>
          <Rise className="card" delay={100}>
            {tool.isMine ? <OwnToolPanel toolId={tool._id} /> : <RequestPanel tool={tool} ownerName={ownerName} />}
          </Rise>
        </aside>
      </div>
    </>
  );
}

function Gallery({ tool }: { tool: Tool }) {
  const [index, setIndex] = useState(0);
  const photos = tool.photos.filter((p): p is typeof p & { url: string } => !!p.url);
  const c = category(tool.category);
  const n = photos.length;
  return (
    <Rise className="card gallery">
      <div className="gmain">
        {n === 0 ? (
          <span className="ph-empty">
            <c.Icon className="lucide" aria-hidden />
          </span>
        ) : (
          photos.map((p, i) => <img key={p.url} src={p.url} alt={i === index ? tool.name : ""} className={i === index ? "" : "out"} aria-hidden={i !== index} />)
        )}
        {n > 1 ? (
          <>
            <span className="gnav l">
              <button type="button" className="rbtn" aria-label="Previous photo" onClick={() => setIndex((index - 1 + n) % n)}>
                <ChevronLeft className="lucide" aria-hidden />
              </button>
            </span>
            <span className="gnav r">
              <button type="button" className="rbtn" aria-label="Next photo" onClick={() => setIndex((index + 1) % n)}>
                <ChevronRight className="lucide" aria-hidden />
              </button>
            </span>
          </>
        ) : null}
        {n > 0 ? (
          <span className="gcount">
            <Images className="lucide" aria-hidden />
            {index + 1} / {n}
          </span>
        ) : null}
      </div>
      {n > 1 ? (
        <div className="gthumbs">
          {photos.map((p, i) => (
            <button key={p.url} type="button" className={cn("gthumb", i === index && "on")} aria-label={`Photo ${i + 1}`} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <img src={p.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
    </Rise>
  );
}

/** Where the tool lends from: only the lender's block of Palmetto Park, on our own drawing. */
function AreaCard({ tool, ownerName }: { tool: Tool; ownerName: string }) {
  const { me } = useSession();
  const lenderArea = tool.owner?.area ?? null;
  const myArea = tool.isMine ? null : (me?.area ?? null);
  const minutes = lenderArea && myArea ? walkMinutes(myArea, lenderArea) : null;
  return (
    <Rise className="card mapcard" delay={120}>
      <div className="card-h">
        <span className="icirc">
          <MapIcon className="lucide" aria-hidden />
        </span>
        <h2>Around the block</h2>
        <span className="chip" data-tip="Never an address or exact spot">
          <ShieldCheck className="lucide" aria-hidden />
          Block only
        </span>
      </div>
      <AreaMap highlight={lenderArea} you={myArea} />
      <div className="map-cap">
        <span className="icirc sm">
          <Footprints className="lucide" aria-hidden />
        </span>
        <span>
          {lenderArea ? (
            <>
              {tool.isMine ? "You lend" : `${ownerName} lends`} from <b>{area(lenderArea).label}</b>
              {minutes === 0 ? ", your block" : minutes ? `, about ${minutes} min away` : ""}
            </>
          ) : (
            <>
              {tool.isMine ? "You lend" : `${ownerName} lends`} from <b>{tool.owner?.neighbourhood ?? "Palmetto Park"}</b>
            </>
          )}
        </span>
      </div>
    </Rise>
  );
}

function OwnToolPanel({ toolId }: { toolId: Id<"tools"> }) {
  const listings = useAppQuery(api.loans.myListings);
  const mine = listings?.find((t) => t._id === toolId);
  const [now] = useState(() => Date.now());
  const events = (mine?.loans ?? [])
    .flatMap((loan) => loan.activity.map((a) => ({ loan, a })))
    .sort((x, y) => y.a.at - x.a.at)
    .slice(0, 4);
  return (
    <>
      <div className="card-h">
        <span className="icirc">
          <Package className="lucide" aria-hidden />
        </span>
        <h2>Your tool</h2>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <Link href={`/listings?edit=${toolId}`} className="btn btn-soft" style={{ flex: 1 }}>
          <Pencil className="lucide" aria-hidden />
          Edit
        </Link>
        <Link href="/incoming" className="btn btn-soft" style={{ flex: 1 }}>
          <Inbox className="lucide" aria-hidden />
          Requests
        </Link>
      </div>
      {events.length ? (
        <div className="own-acts">
          <span className="lbl">Automation</span>
          {events.map(({ loan, a }, i) => {
            const d = describeActivity(a, now);
            return (
              <div key={`${loan._id}:${i}`} className={cn("own-act", d.tone)} data-tip={d.when}>
                <span className="ei">
                  <d.Icon className="lucide" aria-hidden />
                </span>
                <span className="t">
                  <b>{d.label}</b>
                  <small>
                    <Avatar member={loan.borrower} size="xs" alt="" />
                    {loan.borrower?.firstName ?? "Neighbour"} · {fmtRange(loan.startDate, loan.endDate)}
                  </small>
                </span>
                <time>{ago(a.at, now)}</time>
              </div>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

function RequestPanel({ tool, ownerName }: { tool: Tool; ownerName: string }) {
  const today = todayIso();
  const request = useMutation(api.loans.request);
  const cancel = useCancelRequest();
  const toast = useToast();
  const [range, setRange] = useState<Range | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const pick = (day: string) => {
    setError(null);
    setSent(false);
    if (!range || range.end) {
      setRange({ start: day, end: null });
      return;
    }
    if (day < range.start) {
      setRange({ start: day, end: null });
      return;
    }
    for (let d = range.start; d <= day; d = addDays(d, 1)) {
      if (isBooked(d, tool.bookings)) {
        setRange({ start: day, end: null });
        setError("Those days include a booking. Pick days around it.");
        return;
      }
    }
    if (rangeDays(range.start, day) > MAX_DAYS) {
      setError(`A loan can last at most ${MAX_DAYS} days.`);
      return;
    }
    setRange({ start: range.start, end: day });
  };

  const submit = async () => {
    if (!range) {
      setError("Pick the days first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await request({ toolId: tool._id, startDate: range.start, endDate: range.end ?? range.start, note: note.trim() || undefined });
      setSent(true);
      setRange(null);
      setNote("");
      toast(`Request sent to ${ownerName}`, { icon: Send });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const end = range?.end ?? range?.start;
  const open = tool.myLoans.filter((l) => l.status === "pending" || l.phase === "upcoming" || l.phase === "active" || l.phase === "overdue");
  return (
    <>
      <RangeCalendar today={today} bookings={tool.bookings} range={range} onPick={pick} />
      <div className="range-sum">
        {range && end ? (
          <>
            <span className="chip lg">
              <CalendarRange className="lucide" aria-hidden />
              {fmtRange(range.start, end)}
            </span>
            <span className="chip lg">
              {rangeDays(range.start, end)} day{rangeDays(range.start, end) === 1 ? "" : "s"}
            </span>
          </>
        ) : (
          <span className="chip lg">
            <MousePointerClick className="lucide" aria-hidden />
            Pick dates
          </span>
        )}
      </div>
      <textarea
        className="input"
        rows={1}
        maxLength={300}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={`Note for ${ownerName} (optional)`}
        aria-label={`Note for ${ownerName}`}
      />
      {error ? (
        <div className="err" role="alert" style={{ marginTop: 12 }}>
          <TriangleAlert className="lucide" aria-hidden />
          {error}
        </div>
      ) : null}
      <button type="button" className={cn("btn btn-primary btn-lg btn-block", sent && "done")} style={{ marginTop: 12 }} onClick={submit} disabled={busy}>
        {sent ? <Check className="lucide" aria-hidden /> : <HandHelping className="lucide" aria-hidden />}
        {sent ? "Requested" : "Request to borrow"}
      </button>
      <div className="safe">
        <ShieldCheck className="lucide" aria-hidden />
        Free · {ownerName} approves
      </div>
      {open.length ? (
        <div className="my-loans">
          {open.map((loan) => (
            <div key={loan._id} className="inner my-loan">
              <span className="grow">
                You · {fmtRange(loan.startDate, loan.endDate)}
              </span>
              <PhasePill phase={loan.phase} endDate={loan.endDate} />
              {loan.status === "pending" ? (
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ height: 34, padding: "0 12px" }}
                  onClick={async () => {
                    try {
                      await cancel({ loanId: loan._id });
                      toast("Request cancelled");
                    } catch (e) {
                      toast(errorMessage(e), { bad: true });
                    }
                  }}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <span className="sr-only">Today is {fmtDay(today)}</span>
    </>
  );
}
