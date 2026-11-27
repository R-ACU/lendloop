"use client";

import type { FunctionReturnType } from "convex/server";
import { Check, Package, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ToolTile } from "@/components/tools/ToolTile";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, motionReduced, useDelayed, useFirstVisit } from "@/lib/motion";
import { useMarkReturned, useRemoveTool } from "@/lib/mutations";
import { useAppQuery } from "@/lib/session";
import { LoanCard } from "./LoanCard";
import { ToolForm } from "./ToolForm";

export function ListingsView() {
  const first = useFirstVisit("listings");
  return (
    <EntranceContext.Provider value={first}>
      <Listings />
    </EntranceContext.Provider>
  );
}

function Listings() {
  const listings = useAppQuery(api.loans.myListings);
  const slow = useDelayed(listings === undefined);
  const markReturned = useMarkReturned();
  const removeTool = useRemoveTool();
  const toast = useToast();
  const [editId, setEditId] = useState<Id<"tools"> | null>(null);
  const [flash, setFlash] = useState(false);
  const [returning, setReturning] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{ id: Id<"tools">; name: string } | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const form = useRef<HTMLDivElement>(null);

  const focusForm = (id: Id<"tools"> | null) => {
    setEditId(id);
    form.current?.scrollIntoView({ behavior: motionReduced() ? "auto" : "smooth", block: "center" });
    setFlash(true);
    setTimeout(() => setFlash(false), 700);
    setTimeout(() => document.getElementById("tool-name")?.focus({ preventScroll: true }), 300);
  };

  // Deep links from other pages: /listings?new=1 and /listings?edit=<toolId>.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const edit = params.get("edit");
    if (edit || params.has("new")) {
      const t = setTimeout(() => focusForm(edit ? (edit as Id<"tools">) : null), 50);
      window.history.replaceState(null, "", "/listings");
      return () => clearTimeout(t);
    }
  }, []);

  const out = (listings ?? []).flatMap((tool) => tool.loans.map((loan) => ({ tool, loan })));
  const timesLent = (listings ?? []).reduce((n, t) => n + t.timesLent, 0);

  const doReturn = async (loanId: Id<"loans">, name: string) => {
    setReturning((s) => new Set(s).add(loanId));
    try {
      await new Promise((r) => setTimeout(r, motionReduced() ? 0 : 280));
      await markReturned({ loanId });
      toast(`${name} marked returned`, { icon: Check });
    } catch (e) {
      toast(errorMessage(e), { bad: true });
    } finally {
      setReturning((s) => {
        const next = new Set(s);
        next.delete(loanId);
        return next;
      });
    }
  };

  const doDelete = async () => {
    if (!confirm) return;
    setDeleting(true);
    setConfirmError(null);
    try {
      await removeTool({ toolId: confirm.id });
      if (editId === confirm.id) setEditId(null);
      toast("Listing deleted", { icon: Trash2 });
      setConfirm(null);
    } catch (e) {
      setConfirmError(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="page-h">
        <div className="grow">
          <div className="eyebrow">
            <Package className="lucide" aria-hidden />
            {listings ? `${listings.length} tool${listings.length === 1 ? "" : "s"} · lent ${timesLent} time${timesLent === 1 ? "" : "s"}` : "Your tools"}
          </div>
          <h1>My listings</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => focusForm(null)}>
          <Plus className="lucide" aria-hidden />
          Add tool
        </button>
      </div>
      <div className="llay">
        <div className="lleft">
          {listings === undefined ? (
            slow ? <div className="sk" style={{ height: 300, borderRadius: 30 }} aria-busy="true" /> : null
          ) : (
            <>
              <div className="sec-h flush">
                <h2>
                  Out now <span className="count-pill">{out.filter((x) => !returning.has(x.loan._id)).length}</span>
                </h2>
              </div>
              {out.length === 0 ? (
                <div className="card done-note">
                  <span className="icirc sm">
                    <Check className="lucide" aria-hidden />
                  </span>
                  Everything is home
                </div>
              ) : (
                out.map(({ tool, loan }, i) => (
                  <LoanCard
                    key={loan._id}
                    tool={tool}
                    loan={loan}
                    delay={i * 60}
                    returning={returning.has(loan._id)}
                    onReturn={() => doReturn(loan._id, tool.name)}
                  />
                ))
              )}
              <div className="sec-h" style={{ margin: "20px 0 0" }}>
                <h2>
                  My tools <span className="count-pill">{listings.length}</span>
                </h2>
              </div>
              <div className="mygrid">
                {listings.map((tool, i) => (
                  <ToolTile
                    key={tool._id}
                    tool={{ ...tool, availability: availabilityOf(tool) }}
                    showLender={false}
                    showCount
                    selected={editId === tool._id}
                    delay={100 + Math.min(i, 9) * 40}
                    onEdit={() => focusForm(tool._id)}
                    onDelete={() => {
                      setConfirmError(null);
                      setConfirm({ id: tool._id, name: tool.name });
                    }}
                  />
                ))}
                <button type="button" className="addtile" onClick={() => focusForm(null)}>
                  <span className="icirc">
                    <Plus className="lucide" aria-hidden />
                  </span>
                  Add tool
                </button>
              </div>
            </>
          )}
        </div>
        <ToolForm ref={form} editId={editId} flash={flash} onDone={() => setEditId(null)} />
      </div>
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={doDelete}
        busy={deleting}
        error={confirmError}
        title={`Delete ${confirm?.name ?? "tool"}?`}
        icon={<Trash2 className="lucide" aria-hidden />}
        confirmLabel="Delete"
      >
        <p className="muted">Open requests for it are declined.</p>
      </ConfirmDialog>
    </>
  );
}

type Listing = FunctionReturnType<typeof api.loans.myListings>[number];

/** My-listings rows carry loans, not an availability object: derive the photo pill from them. */
function availabilityOf(tool: Listing) {
  const overdue = tool.loans.find((l) => l.phase === "overdue");
  if (overdue) return { state: "overdue" as const, backOn: overdue.endDate, daysOverdue: overdue.daysOverdue };
  const active = tool.loans.find((l) => l.phase === "active");
  if (active) return { state: "on_loan" as const, backOn: active.endDate };
  if (tool.pendingCount > 0) return { state: "requested" as const, pending: tool.pendingCount };
  return { state: "available" as const };
}
