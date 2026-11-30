"use client";

import {
  Activity,
  AlarmClock,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronRight,
  Inbox,
  LayoutGrid,
  Plus,
  Repeat2,
  Search,
  SlidersHorizontal,
  Trees,
  UserPlus,
  Wind,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FunctionReturnType } from "convex/server";
import { useMemo, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ToolTile } from "@/components/tools/ToolTile";
import lawn from "@/images/lawn.webp";
import { Avatar } from "@/components/ui/Avatar";
import { CountUp } from "@/components/ui/CountUp";
import { Dropdown } from "@/components/ui/Dropdown";
import { Rise } from "@/components/ui/Rise";
import { Segmented } from "@/components/ui/Segmented";
import { Thumb } from "@/components/ui/Thumb";
import { useToast } from "@/components/ui/Toast";
import { CATEGORY_META, type Category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { ageShort, addDays, dayOfMonth, fmtDay, fmtRange, mondayOf, todayIso, WEEKDAYS } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, motionReduced, useDelayed, useEntrance, useFirstVisit } from "@/lib/motion";
import { useDecide } from "@/lib/mutations";
import { useAppQuery, useSession } from "@/lib/session";

type StatusFilter = "any" | "available" | "requested" | "on_loan";

export function BrowseView() {
  const first = useFirstVisit("browse");
  return (
    <EntranceContext.Provider value={first}>
      <Browse />
    </EntranceContext.Provider>
  );
}

function Browse() {
  const { me } = useSession();
  const tools = useAppQuery(api.tools.list, {});
  const neighbours = useMemo(() => {
    const seen = new Map<string, NonNullable<NonNullable<typeof tools>[number]["owner"]>>();
    for (const tool of tools ?? []) if (tool.owner && !tool.isMine && !seen.has(tool.owner._id)) seen.set(tool.owner._id, tool.owner);
    return Array.from(seen.values()).slice(0, 6);
  }, [tools]);

  return (
    <>
      <div className="page-h">
        <div className="grow">
          <div className="eyebrow">
            <Trees className="lucide" aria-hidden />
            {me?.neighbourhood ?? "Palmetto Park"}
          </div>
          <h1>Hi, {me?.firstName ?? "neighbour"}</h1>
        </div>
        <div className="faces" aria-label="Neighbours">
          {neighbours.map((n) => (
            <Link key={n._id} href={`/members/${n._id}`} data-tip={n.firstName} aria-label={n.firstName}>
              <Avatar member={n} size="md" alt="" />
            </Link>
          ))}
        </div>
      </div>
      <div className="bento">
        <LoansHero />
        <AroundYou />
        <RequestsCard />
      </div>
      <StormStrip tools={tools} />
      <Feed tools={tools} />
    </>
  );
}

/* ------------------------------------------------------------------ hero: your loans */

function LoansHero() {
  const router = useRouter();
  const listings = useAppQuery(api.loans.myListings);
  const requests = useAppQuery(api.loans.myRequests);
  const incoming = useAppQuery(api.loans.incoming);
  const today = todayIso();

  const lent = (listings ?? []).flatMap((tool) =>
    tool.loans.filter((l) => l.phase === "active" || l.phase === "overdue").map((loan) => ({ tool, loan })),
  );
  const borrowing = (requests ?? []).filter((r) => r.phase === "active" || r.phase === "overdue");
  const overdue = lent.filter((x) => x.loan.phase === "overdue").length + borrowing.filter((r) => r.phase === "overdue").length;

  type Mark = { tone: "r" | "a" | "b"; tip: string };
  const marks = new Map<string, Mark>();
  const mark = (day: string, m: Mark) => {
    if (!marks.has(day) || m.tone === "r") marks.set(day, m);
  };
  for (const { tool, loan } of lent) mark(loan.endDate, { tone: loan.phase === "overdue" ? "r" : "a", tip: `${tool.name} · back` });
  for (const r of borrowing) mark(r.endDate, { tone: r.phase === "overdue" ? "r" : "a", tip: `${r.tool?.name ?? "Tool"} · due` });
  for (const r of requests ?? []) if (r.phase === "upcoming") mark(r.startDate, { tone: "a", tip: `${r.tool?.name ?? "Tool"} · pick up` });
  for (const r of incoming ?? []) if (!r.expired) mark(r.startDate, { tone: "b", tip: `${r.tool?.name ?? "Tool"} · ${r.borrower?.firstName ?? ""}` });
  const start = mondayOf(today);
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));

  const strip = [
    ...lent.map(({ tool, loan }) => ({
      key: loan._id,
      href: `/tools/${tool._id}`,
      name: tool.name,
      photoUrl: tool.photoUrl,
      category: tool.category,
      out: true,
      who: loan.borrower,
      red: loan.phase === "overdue",
      text: loan.phase === "overdue" ? `${loan.daysOverdue}d overdue` : `Due ${fmtDay(loan.endDate)}`,
    })),
    ...borrowing.map((r) => ({
      key: r._id,
      href: r.tool ? `/tools/${r.tool._id}` : "/requests",
      name: r.tool?.name ?? "Tool",
      photoUrl: r.tool?.photoUrl ?? null,
      category: r.tool?.category,
      out: false,
      who: r.owner,
      red: r.phase === "overdue",
      text: r.phase === "overdue" ? "Overdue" : `Due ${fmtDay(r.endDate)}`,
    })),
  ]
    .sort((a, b) => Number(b.red) - Number(a.red))
    .slice(0, 3);

  const ready = listings !== undefined && requests !== undefined;
  return (
    <Rise className="card island hero" aria-label="Your loans">
      <div className="card-h">
        <span className="icirc">
          <Repeat2 className="lucide" aria-hidden />
        </span>
        <h2>Your loans</h2>
        <Link href="/listings" className="rbtn" data-tip="My listings" aria-label="My listings">
          <ArrowUpRight className="lucide" aria-hidden />
        </Link>
      </div>
      <div className="stats3">
        <button type="button" className="inner stat lime" onClick={() => router.push("/listings")} style={{ border: 0, textAlign: "left", color: "inherit" }}>
          <span className="lab">
            <ArrowUpRight className="lucide" aria-hidden />
            Lent out
          </span>
          <span className="row2">
            <span className="big num">{ready ? <CountUp value={lent.length} /> : "–"}</span>
            <span className="stack">
              {lent.slice(0, 2).map(({ tool, loan }) => (
                <Thumb key={loan._id} url={tool.photoUrl} name={tool.name} cat={tool.category} />
              ))}
            </span>
          </span>
        </button>
        <button type="button" className="inner stat" onClick={() => router.push("/requests")} style={{ border: 0, textAlign: "left", color: "inherit" }}>
          <span className="lab">
            <ArrowDownLeft className="lucide" aria-hidden />
            Borrowing
          </span>
          <span className="row2">
            <span className="big num">{ready ? <CountUp value={borrowing.length} /> : "–"}</span>
            <span className="stack">
              {borrowing.slice(0, 2).map((r) => (
                <Thumb key={r._id} url={r.tool?.photoUrl} name={r.tool?.name ?? "Tool"} cat={r.tool?.category} />
              ))}
            </span>
          </span>
        </button>
        <button
          type="button"
          className={cn("inner stat", overdue > 0 && "red")}
          onClick={() => router.push("/listings")}
          style={{ border: 0, textAlign: "left", color: "inherit" }}
        >
          <span className="lab">
            <AlarmClock className="lucide" aria-hidden />
            Overdue
          </span>
          <span className="row2">
            <span className="big num">{ready ? <CountUp value={overdue} /> : "–"}</span>
          </span>
        </button>
      </div>
      <div className="inner week" aria-label="Next two weeks">
        {days.map((day, i) => {
          const m = marks.get(day);
          const isToday = day === today;
          return (
            <div key={day} className={cn("day", day < today && "past", isToday && "today")} data-tip={m ? m.tip : isToday ? "Today" : undefined}>
              {WEEKDAYS[i % 7]}
              <b>{dayOfMonth(day)}</b>
              <span className={cn("mk", m?.tone)} />
            </div>
          );
        })}
      </div>
      {strip.length ? (
        <div className="hloans">
          {strip.map((x) => (
            <Link key={x.key} href={x.href} className="inner hl">
              <Thumb url={x.photoUrl} name={x.name} cat={x.category} size="sm" />
              <span className="t">
                <b>{x.name}</b>
                <small className={cn(x.red && "red")}>
                  <span className="dir">{x.out ? <ArrowUpRight className="lucide" aria-label="Lent out" /> : <ArrowDownLeft className="lucide" aria-label="Borrowing" />}</span>
                  <Avatar member={x.who} size="xs" alt="" />
                  {x.text}
                </small>
              </span>
            </Link>
          ))}
        </div>
      ) : ready ? (
        <div className="hero-empty">
          <span className="icirc sm">
            <Check className="lucide" aria-hidden />
          </span>
          Nothing out right now
        </div>
      ) : null}
    </Rise>
  );
}

/* ------------------------------------------------------------------ around you */

function AroundYou() {
  const feed = useAppQuery(api.loans.recentActivity);
  const slow = useDelayed(feed === undefined);
  const [now] = useState(() => Date.now());
  return (
    <Rise className="card actcard" delay={60}>
      <div className="card-h">
        <span className="icirc">
          <Activity className="lucide" aria-hidden />
        </span>
        <h2>Around you</h2>
        <span className="count-pill live">Live</span>
      </div>
      <div className="acts">
        {feed === undefined ? (
          slow ? Array.from({ length: 4 }, (_, i) => <div key={i} className="sk" style={{ height: 48, borderRadius: 20 }} />) : null
        ) : feed.length === 0 ? (
          <div className="done-note">Quiet so far</div>
        ) : (
          feed.slice(0, 4).map((entry, i) => {
            const actor = entry.isMe.actor ? "You" : entry.actor.firstName;
            const other = entry.other ? (entry.isMe.other ? "you" : entry.other.firstName) : null;
            const tool = entry.tool;
            const what = tool?.name.toLowerCase() ?? "";
            const href = tool ? `/tools/${tool._id}` : `/members/${entry.actor._id}`;
            return (
              <Rise as={Link} key={entry.key} href={href} className="act" delay={150 + i * 50}>
                <span className="pair">
                  <Avatar member={entry.actor} size="md" alt="" />
                  {entry.other ? <Avatar member={entry.other} size="md" alt="" /> : null}
                </span>
                <span className="tx">
                  <b>{actor}</b>{" "}
                  {entry.kind === "joined" ? (
                    <>joined the loop</>
                  ) : entry.kind === "listed" ? (
                    <>listed a {what}</>
                  ) : entry.kind === "lent" ? (
                    <>
                      lent the {what} to <b>{other}</b>
                    </>
                  ) : (
                    <>
                      returned the {what} to <b>{other}</b>
                    </>
                  )}
                </span>
                {tool ? (
                  <Thumb url={tool.photoUrl} name={tool.name} cat={tool.category} size="sm" />
                ) : (
                  <span className="thumb sm" aria-hidden>
                    <span className="ph-empty">
                      <UserPlus className="lucide" />
                    </span>
                  </span>
                )}
                <time dateTime={new Date(entry.at).toISOString()}>{ageShort(entry.at, now)}</time>
              </Rise>
            );
          })
        )}
      </div>
    </Rise>
  );
}

/* ------------------------------------------------------------------ requests */

function RequestsCard() {
  const incoming = useAppQuery(api.loans.incoming);
  const { approve, decline } = useDecide();
  const toast = useToast();
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const open = (incoming ?? []).filter((r) => !r.expired);

  const decide = async (id: Id<"loans">, ok: boolean, who: string) => {
    setLeaving((s) => new Set(s).add(id));
    await new Promise((r) => setTimeout(r, motionReduced() ? 0 : 260));
    try {
      await (ok ? approve : decline)({ loanId: id });
      toast(ok ? `Approved · ${who} notified` : "Declined", { icon: ok ? Check : X });
    } catch (e) {
      toast(errorMessage(e), { bad: true });
    } finally {
      setLeaving((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <Rise className="card reqcard" delay={100}>
      <div className="card-h">
        <span className="icirc">
          <Inbox className="lucide" aria-hidden />
        </span>
        <h2>
          Requests {open.length ? <span className="count-pill">{open.length}</span> : null}
        </h2>
        <Link href="/incoming" className="rbtn" data-tip="Incoming" aria-label="Incoming">
          <ArrowUpRight className="lucide" aria-hidden />
        </Link>
      </div>
      <div className="reqlist">
        {incoming === undefined ? null : open.length === 0 ? (
          <div className="done-note">
            <span className="icirc sm">
              <CheckCheck className="lucide" aria-hidden />
            </span>
            All caught up
          </div>
        ) : (
          open.slice(0, 3).map((r) => (
            <div key={r._id} className={cn("req", leaving.has(r._id) && "gone")}>
              <Thumb url={r.tool?.photoUrl} name={r.tool?.name ?? "Tool"} cat={r.tool?.category} />
              <Avatar member={r.borrower} size="sm" alt="" />
              <Link href="/incoming" className="t">
                <b>{r.tool?.name}</b>
                <small>
                  {r.borrower?.firstName} · {fmtRange(r.startDate, r.endDate)}
                </small>
              </Link>
              <button
                type="button"
                className="rbtn danger"
                data-tip="Decline"
                aria-label={`Decline ${r.borrower?.firstName}'s request`}
                onClick={() => decide(r._id, false, r.borrower?.firstName ?? "")}
              >
                <X className="lucide" aria-hidden />
              </button>
              <button
                type="button"
                className="rbtn ok"
                data-tip={r.conflict ? "Overlaps a loan" : "Approve"}
                aria-label={`Approve ${r.borrower?.firstName}'s request`}
                disabled={r.conflict}
                onClick={() => decide(r._id, true, r.borrower?.firstName ?? "")}
              >
                <Check className="lucide" aria-hidden />
              </button>
            </div>
          ))
        )}
      </div>
    </Rise>
  );
}

/* ------------------------------------------------------------------ feed */

type ToolList = FunctionReturnType<typeof api.tools.list> | undefined;

/* ------------------------------------------------------------------ storm prep strip */

const KIT: Category[] = ["ladders_access", "power_tools", "cleaning", "moving_transport"];

/** Seasonal strip over the lawn: neighbours' storm-prep tools that are free today. */
function StormStrip({ tools }: { tools: ToolList }) {
  const kit = (tools ?? []).filter((t) => !t.isMine && t.availability.state === "available" && KIT.includes(t.category));
  if (!kit.length) return null;
  const ladders = kit.filter((t) => t.category === "ladders_access").length;
  const drills = kit.filter((t) => t.category === "power_tools").length;
  const parts = [ladders ? `${ladders} ladder${ladders === 1 ? "" : "s"}` : null, drills ? `${drills} drill${drills === 1 ? "" : "s"}` : null].filter(Boolean);
  return (
    <Rise className="storm-strip" delay={140}>
      <Image src={lawn} alt="" fill sizes="(max-width: 720px) 100vw, 1300px" quality={65} style={{ objectFit: "cover" }} />
      <div className="bub">
        <span className="ic">
          <Wind className="lucide" aria-hidden />
        </span>
        <span className="t">
          <b>storm prep kit</b>
          <span>{parts.length ? `${parts.join(" and ")} free near you` : `${kit.length} storm tools free near you`}</span>
        </span>
      </div>
      <div className="thumbs">
        {kit.slice(0, 4).map((t) => (
          <Link key={t._id} href={`/tools/${t._id}`} data-tip={t.name} aria-label={t.name}>
            <Thumb url={t.photoUrl} name={t.name} cat={t.category} size="lg" />
          </Link>
        ))}
      </div>
    </Rise>
  );
}

function Feed({ tools }: { tools: ToolList }) {
  const [cat, setCat] = useState<Category | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("any");
  const [filtered, setFiltered] = useState(false);
  const entrance = useEntrance();
  const scroller = useRef<HTMLDivElement>(null);
  const slow = useDelayed(tools === undefined);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tools ?? []) map.set(t.category, (map.get(t.category) ?? 0) + 1);
    return map;
  }, [tools]);
  const list = (tools ?? []).filter(
    (t) =>
      (cat === "all" || t.category === cat) &&
      (status === "any" || t.availability.state === status || (status === "on_loan" && t.availability.state === "overdue")),
  );

  return (
    <>
      <div className="sec-h">
        <h2>
          Near you <span className="count-pill">{tools ? list.length : 0}</span>
        </h2>
        <span className="grow" />
        <Dropdown<StatusFilter>
          label="Status"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setFiltered(true);
          }}
          leading={<SlidersHorizontal className="lucide" aria-hidden />}
          options={[
            { value: "any", label: "Any status" },
            { value: "available", label: "Available" },
            { value: "requested", label: "Requested" },
            { value: "on_loan", label: "On loan" },
          ]}
        />
      </div>
      <div className="catrow">
        <div className="cats-scroll" ref={scroller}>
          <Segmented<Category | "all">
            label="Category"
            value={cat}
            onChange={(v) => {
              setCat(v);
              setFiltered(true);
              const el = scroller.current?.querySelector<HTMLElement>(`[data-cat="${v}"]`);
              el?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: motionReduced() ? "auto" : "smooth" });
            }}
            items={[
              {
                value: "all",
                label: "All",
                icon: <LayoutGrid className="lucide" aria-hidden data-cat="all" />,
                extra: <span className="cnt">{tools?.length ?? 0}</span>,
              },
              ...CATEGORY_META.map((c) => ({
                value: c.key,
                label: c.label,
                icon: <c.Icon className="lucide" aria-hidden data-cat={c.key} />,
                extra: counts.get(c.key) ? <span className="cnt">{counts.get(c.key)}</span> : null,
              })),
            ]}
          />
        </div>
        <button
          type="button"
          className="ibtn"
          data-tip="More"
          aria-label="Scroll categories"
          onClick={() => scroller.current?.scrollBy({ left: 360, behavior: motionReduced() ? "auto" : "smooth" })}
        >
          <ChevronRight className="lucide" aria-hidden />
        </button>
      </div>
      {tools === undefined ? (
        slow ? (
          <div className="sk-grid" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="sk sk-tile" />
            ))}
          </div>
        ) : null
      ) : list.length === 0 ? (
        <div className="feed">
          <div className="empty">
            <span className="icirc">
              <Search className="lucide" aria-hidden />
            </span>
            <b>Nothing here yet</b>
            <Link href="/listings?new=1" className="btn btn-soft">
              <Plus className="lucide" aria-hidden />
              Lend one
            </Link>
          </div>
        </div>
      ) : (
        <EntranceContext.Provider value={entrance || filtered}>
          <div className="feed" key={`${cat}:${status}`}>
            {list.map((tool, i) => (
              <ToolTile key={tool._id} tool={tool} delay={Math.min(i, 12) * 25} />
            ))}
          </div>
        </EntranceContext.Provider>
      )}
    </>
  );
}
