"use client";

/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs */
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  AlarmClock,
  BadgeCheck,
  CircleCheck,
  FileClock,
  LayoutGrid,
  List,
  MailWarning,
  Package,
  Repeat2,
  RotateCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UsersRound,
  Webhook,
  MapPinCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar } from "@/components/ui/Avatar";
import { CountUp } from "@/components/ui/CountUp";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { PhasePill } from "@/components/ui/Pills";
import { Rise } from "@/components/ui/Rise";
import { Segmented } from "@/components/ui/Segmented";
import { Thumb } from "@/components/ui/Thumb";
import { useToast } from "@/components/ui/Toast";
import { describeActivity } from "@/lib/activity";
import { category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { ago, daysBetween, fmtRange, todayIso } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, useDelayed, useFirstVisit } from "@/lib/motion";
import { useAdminRemove, useSetTrusted } from "@/lib/mutations";
import { useAppQuery, useSession } from "@/lib/session";

type Loan = FunctionReturnType<typeof api.loans.allLoans>[number];
type LoanTab = "all" | "open" | "past";

export function AdminView() {
  const { me } = useSession();
  const first = useFirstVisit("admin");
  if (!me) return null;
  if (me.role !== "admin") {
    return (
      <div className="card state-card" style={{ marginTop: 24 }}>
        <span className="icirc">
          <ShieldCheck className="lucide" aria-hidden />
        </span>
        <b>Admins only</b>
        <Link href="/browse" className="btn btn-soft">
          Back to browse
        </Link>
      </div>
    );
  }
  return (
    <EntranceContext.Provider value={first}>
      <Admin neighbourhood={me.neighbourhood} />
    </EntranceContext.Provider>
  );
}

function Admin({ neighbourhood }: { neighbourhood: string }) {
  const members = useAppQuery(api.admin.members);
  const tools = useAppQuery(api.tools.list, {});
  const loans = useAppQuery(api.loans.allLoans, {});
  const slow = useDelayed(loans === undefined);
  const active = (loans ?? []).filter((l) => l.phase === "active" || l.phase === "overdue").length;
  const overdue = (loans ?? []).filter((l) => l.phase === "overdue").length;

  const stats = [
    { label: "Members", value: members?.length, Icon: UsersRound, faces: members?.slice(0, 4) },
    { label: "Listings", value: tools?.length, Icon: Package },
    { label: "Active loans", value: loans ? active : undefined, Icon: Repeat2 },
    { label: "Overdue", value: loans ? overdue : undefined, Icon: AlarmClock, red: true },
  ];

  return (
    <>
      <div className="page-h">
        <div className="grow">
          <div className="eyebrow">
            <span className="admin-badge">
              <ShieldCheck className="lucide" aria-hidden />
              Admin
            </span>
          </div>
          <h1>{neighbourhood}</h1>
        </div>
      </div>
      <div className="bento">
        <div className="astats">
          {stats.map((s, i) => (
            <Rise key={s.label} className="card astat" delay={i * 40}>
              <div className="lab">
                <span className={cn("icirc sm", s.red && "red")}>
                  <s.Icon className="lucide" aria-hidden />
                </span>
                {s.label}
              </div>
              <div className="bot">
                <span className={cn("big num", s.red && (s.value ?? 0) > 0 && "red")}>{s.value === undefined ? "–" : <CountUp value={s.value} />}</span>
                {s.faces ? (
                  <span className="faces">
                    {s.faces.map((m) => (
                      <Avatar key={m._id} member={m} alt="" />
                    ))}
                  </span>
                ) : null}
              </div>
            </Rise>
          ))}
        </div>
        {loans === undefined ? (
          slow ? <div className="sk aloans" style={{ height: 400, borderRadius: 30 }} aria-busy="true" /> : <div className="aloans" />
        ) : (
          <AllLoans loans={loans} />
        )}
        <TrustedLenders members={members} />
        <AutomationHealth />
        <AuditLog />
        <AllListings tools={tools} />
      </div>
    </>
  );
}

function AllLoans({ loans }: { loans: Loan[] }) {
  const [tab, setTab] = useState<LoanTab>("open");
  const router = useRouter();
  const open = new Set(["pending", "upcoming", "active", "overdue"]);
  const list = loans
    .filter((l) => (tab === "open" ? open.has(l.phase) : tab === "past" ? !open.has(l.phase) : true))
    .sort((a, b) => Number(b.phase === "overdue") - Number(a.phase === "overdue"))
    .slice(0, 14);
  const today = todayIso();
  return (
    <Rise className="card aloans" delay={80}>
      <div className="card-h">
        <span className="icirc">
          <List className="lucide" aria-hidden />
        </span>
        <h2>
          All loans <span className="count-pill">{loans.length}</span>
        </h2>
        <Segmented<LoanTab>
          label="Filter loans"
          className="on-inner soft"
          value={tab}
          onChange={setTab}
          items={[
            { value: "open", label: "Open" },
            { value: "past", label: "Past" },
            { value: "all", label: "All" },
          ]}
        />
      </div>
      <div className="rows">
        {list.length === 0 ? <div className="done-note">Nothing here</div> : null}
        {list.map((l) => {
          const latest = l.activity[0];
          const d = latest ? describeActivity(latest) : null;
          return (
            <div
              key={l._id}
              className="arow"
              role="link"
              tabIndex={0}
              onClick={() => l.tool && !l.tool.removed && router.push(`/tools/${l.tool._id}`)}
              onKeyDown={(e) => e.key === "Enter" && l.tool && !l.tool.removed && router.push(`/tools/${l.tool._id}`)}
            >
              <Thumb url={l.tool?.photoUrl} name={l.tool?.name ?? "Tool"} />
              <span className="nm">
                {l.tool?.name ?? "Tool"}
                {l.tool?.removed ? <span className="muted"> · removed</span> : null}
                {l.hasHandover ? (
                  <span className="spot-chip" data-tip="Handover set (only the two neighbours see where)">
                    <MapPinCheck className="lucide" aria-hidden />
                    Handover
                  </span>
                ) : null}
              </span>
              <span className="duo" data-tip={`${l.owner?.firstName ?? "?"} → ${l.borrower?.firstName ?? "?"}`}>
                <Avatar member={l.owner} size="sm" alt="" />
                <Avatar member={l.borrower} size="sm" alt="" />
              </span>
              <span className="dt">{fmtRange(l.startDate, l.endDate)}</span>
              <PhasePill phase={l.phase} endDate={l.endDate} daysOverdue={l.phase === "overdue" ? daysBetween(l.endDate, today) : undefined} />
              {d ? (
                <span className={cn("rem", d.tone === "ok" && "ok", d.tone === "fail" && "warn")} data-tip={d.sentence}>
                  <d.Icon className="lucide" aria-hidden />
                  {d.label}
                </span>
              ) : (
                <span className="rem">–</span>
              )}
            </div>
          );
        })}
      </div>
    </Rise>
  );
}

function TrustedLenders({ members }: { members: FunctionReturnType<typeof api.admin.members> | undefined }) {
  const setTrusted = useSetTrusted();
  const toast = useToast();
  return (
    <Rise className="card alenders" delay={120}>
      <div className="card-h">
        <span className="icirc">
          <BadgeCheck className="lucide" aria-hidden />
        </span>
        <h2>Trusted Lenders</h2>
      </div>
      <div className="rows">
        {(members ?? []).map((m) => (
          <div key={m._id} className="lrow">
            <Link href={`/members/${m._id}`} aria-label={m.firstName}>
              <Avatar member={m} size="md" alt="" />
            </Link>
            <div className="t">
              <b>
                {m.firstName}
                {m.role === "admin" ? (
                  <span className="role admin">
                    <ShieldCheck className="lucide" aria-hidden />
                    Admin
                  </span>
                ) : null}
              </b>
              <small>
                {m.toolCount} tool{m.toolCount === 1 ? "" : "s"}
              </small>
            </div>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={m.trustedLender}
              aria-label={`Trusted Lender: ${m.firstName}`}
              onClick={async () => {
                const next = !m.trustedLender;
                try {
                  await setTrusted({ userId: m._id, trusted: next });
                  toast(next ? `${m.firstName} is a Trusted Lender` : "Badge removed", { icon: next ? BadgeCheck : Trash2 });
                } catch (e) {
                  toast(errorMessage(e), { bad: true });
                }
              }}
            />
          </div>
        ))}
      </div>
    </Rise>
  );
}

function AutomationHealth() {
  const health = useAppQuery(api.admin.automationHealth);
  const retry = useMutation(api.admin.retryDelivery);
  const toast = useToast();
  const [now] = useState(() => Date.now());
  if (!health) return <div className="ahealth" />;
  const stats = [
    { label: "Delivered", value: health.outbox.delivered, Icon: Send },
    { label: "Queued", value: health.outbox.pending, Icon: Webhook },
    { label: "Dead", value: health.outbox.dead, Icon: MailWarning, red: health.outbox.dead > 0 },
    { label: "Reminders 7d", value: health.reminders.sentLast7Days, Icon: AlarmClock, red: health.reminders.failedLast7Days > 0 },
  ];
  const problems = health.dead.length + health.workflowErrors.length + health.deliveryFailures.length + health.signatureRejections.length;
  return (
    <Rise className="card ahealth" delay={160}>
      <div className="card-h">
        <span className="icirc">
          <Webhook className="lucide" aria-hidden />
        </span>
        <h2>Automation health</h2>
        {problems === 0 ? (
          <span className="pill p-approved">Healthy</span>
        ) : health.outbox.dead || health.workflowErrors.length ? (
          <span className="pill p-overdue">Needs a look</span>
        ) : (
          <span className="pill p-pending">Recovered</span>
        )}
      </div>
      <div className="hstats">
        {stats.map((s) => (
          <div key={s.label} className={cn("inner hstat", s.red && "red")}>
            <span className="lab">
              <s.Icon className="lucide" aria-hidden />
              {s.label}
            </span>
            <CountUp className="big num" value={s.value} />
          </div>
        ))}
      </div>
      {health.dead.length ? (
        <>
          <div className="hsub">Dead deliveries</div>
          <div className="hlist">
            {health.dead.map((row) => (
              <div key={row._id} className="hitem">
                <span className="icirc sm red">
                  <MailWarning className="lucide" aria-hidden />
                </span>
                <span className="t">
                  <b>
                    {row.type} · {row.attempts} attempts
                  </b>
                  <small>{row.lastError ?? "No response"}</small>
                </span>
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ height: 36, padding: "0 14px" }}
                  onClick={async () => {
                    try {
                      await retry({ outboxId: row._id });
                      toast("Queued again", { icon: RotateCw });
                    } catch (e) {
                      toast(errorMessage(e), { bad: true });
                    }
                  }}
                >
                  <RotateCw className="lucide" aria-hidden />
                  Retry
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {health.workflowErrors.length ? (
        <>
          <div className="hsub">Workflow errors</div>
          <div className="hlist">
            {health.workflowErrors.slice(0, 4).map((e) => (
              <div key={e._id} className="hitem">
                <span className="icirc sm red">
                  <TriangleAlert className="lucide" aria-hidden />
                </span>
                <span className="t">
                  <b>{e.detail ?? "Workflow error"}</b>
                  <small>{ago(e.at, now)}</small>
                </span>
                <span />
              </div>
            ))}
          </div>
        </>
      ) : null}
      {health.deliveryFailures.length ? (
        <>
          <div className="hsub">Failed attempts</div>
          <div className="hlist">
            {health.deliveryFailures.slice(0, 4).map((f, i) => (
              <div key={`${f.at}:${i}`} className="hitem">
                <span className="icirc sm">
                  <RotateCw className="lucide" aria-hidden />
                </span>
                <span className="t">
                  <b>
                    Attempt {f.attempt} · {f.status === "retried" ? "retried" : "gave up"}
                  </b>
                  <small>{f.detail ?? ago(f.at, now)}</small>
                </span>
                <small className="muted">{ago(f.at, now)}</small>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {health.signatureRejections.length ? (
        <>
          <div className="hsub">Rejected signatures</div>
          <div className="hlist">
            {health.signatureRejections.slice(0, 4).map((r) => (
              <div key={r._id} className="hitem">
                <span className="icirc sm red">
                  <ShieldAlert className="lucide" aria-hidden />
                </span>
                <span className="t">
                  <b>{r.path}</b>
                  <small>{r.reason ?? "Bad signature"}</small>
                </span>
                <small className="muted">{ago(r.at, now)}</small>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {problems === 0 ? (
        <div className="done-note">
          <span className="icirc sm">
            <CircleCheck className="lucide" aria-hidden />
          </span>
          No failed runs
        </div>
      ) : null}
    </Rise>
  );
}

const AUDIT_LABEL: Record<string, string> = {
  "tool.removed": "Listing removed",
  "user.trusted_set": "Trusted Lender set",
  "user.trusted_unset": "Trusted Lender removed",
  "user.role_granted": "Admin granted",
  "user.role_revoked": "Admin revoked",
  "outbox.retried": "Delivery retried",
  "signature.rejected": "Signature rejected",
};

function AuditLog() {
  const log = useAppQuery(api.admin.auditLog);
  const [now] = useState(() => Date.now());
  return (
    <Rise className="card aaudit" delay={200}>
      <div className="card-h">
        <span className="icirc">
          <FileClock className="lucide" aria-hidden />
        </span>
        <h2>Audit log</h2>
      </div>
      <div className="hlist">
        {log === undefined ? null : log.length === 0 ? (
          <div className="done-note">Nothing yet</div>
        ) : (
          log.slice(0, 8).map((entry) => (
            <div key={entry._id} className="hitem">
              <span className={cn("icirc sm", entry.action === "signature.rejected" && "red")}>
                <FileClock className="lucide" aria-hidden />
              </span>
              <span className="t">
                <b>{AUDIT_LABEL[entry.action] ?? entry.action}</b>
                <small>{entry.actor ?? "System"}{entry.detail ? ` · ${entry.detail}` : ""}</small>
              </span>
              <small className="muted">{ago(entry.at, now)}</small>
            </div>
          ))
        )}
      </div>
    </Rise>
  );
}

function AllListings({ tools }: { tools: FunctionReturnType<typeof api.tools.list> | undefined }) {
  const remove = useAdminRemove();
  const toast = useToast();
  const [target, setTarget] = useState<{ id: Id<"tools">; name: string } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await remove({ toolId: target.id, reason: reason.trim() || undefined });
      toast("Listing removed", { icon: Trash2 });
      setTarget(null);
      setReason("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Rise className="card alist" delay={240}>
      <div className="card-h">
        <span className="icirc">
          <LayoutGrid className="lucide" aria-hidden />
        </span>
        <h2>
          All listings <span className="count-pill">{tools?.length ?? 0}</span>
        </h2>
      </div>
      <div className="agrid">
        {(tools ?? []).map((t) => {
          const c = category(t.category);
          return (
            <div key={t._id} className="aitem">
              <div className="photo">
                <Link href={`/tools/${t._id}`} aria-label={t.name} style={{ position: "absolute", inset: 0 }}>
                  {t.photoUrl ? (
                    <img src={t.photoUrl} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <span className="ph-empty">
                      <c.Icon className="lucide" aria-hidden />
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  className="rbtn sm"
                  data-tip="Remove"
                  aria-label={`Remove ${t.name}`}
                  onClick={() => {
                    setError(null);
                    setTarget({ id: t._id, name: t.name });
                  }}
                >
                  <Trash2 className="lucide" aria-hidden />
                </button>
              </div>
              <div className="foot">
                <Avatar member={t.owner} size="xs" alt="" />
                <b>{t.name}</b>
              </div>
            </div>
          );
        })}
      </div>
      <ConfirmDialog
        open={target !== null}
        onClose={() => setTarget(null)}
        onConfirm={confirm}
        busy={busy}
        error={error}
        title={`Remove ${target?.name ?? "listing"}?`}
        icon={<Trash2 className="lucide" aria-hidden />}
        confirmLabel="Remove"
      >
        <p className="muted">Open requests are cancelled and the borrowers notified. This is logged.</p>
        <input className="input" value={reason} maxLength={120} placeholder="Reason (optional)" aria-label="Reason" onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
    </Rise>
  );
}
