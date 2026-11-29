"use client";

import { CalendarRange, Check, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Thumb } from "@/components/ui/Thumb";
import type { Category } from "@/lib/categories";
import { fmtRange } from "@/lib/dates";
import { useLastValue } from "@/lib/motion";
import { HANDOVER_NOTE_MAX as NOTE_MAX, HANDOVER_TIME_MAX as TIME_MAX, type HandoverInput } from "@/lib/handover";

export type ApproveTarget = {
  borrowerName: string;
  tool: { name: string; photoUrl: string | null; category?: Category };
  startDate: string;
  endDate: string;
};

export type { HandoverInput };

/**
 * Approving asks where the tool changes hands: a short free-text note ("Library on Main St, by
 * the bikes", "Blue gate, 14 Palm St") that only this borrower sees, plus an optional time.
 * Nothing like an address is stored on a profile; the note lives on this loan and is deleted
 * when it ends.
 */
export function ApproveSheet({
  target,
  onClose,
  onApprove,
}: {
  target: ApproveTarget | null;
  onClose: () => void;
  onApprove: (handover: HandoverInput) => Promise<void>;
}) {
  const shown = useLastValue(target);
  return (
    <Sheet open={target !== null} onClose={onClose} label="Where do you hand it over?">
      {shown ? <ApproveForm target={shown} onClose={onClose} onApprove={onApprove} /> : null}
    </Sheet>
  );
}

function ApproveForm({ target, onClose, onApprove }: { target: ApproveTarget; onClose: () => void; onApprove: (h: HandoverInput) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!note.trim()) return setError(`Say where ${target.borrowerName} finds you.`);
    setBusy(true);
    setError(null);
    try {
      await onApprove({ note: note.trim(), time: time.trim() || undefined });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <form
      className="hand"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="hand-top">
        <Thumb url={target.tool.photoUrl} name={target.tool.name} cat={target.tool.category} size="lg" />
        <div className="t">
          <h2>where do you hand it over?</h2>
          <small>
            <CalendarRange className="lucide" aria-hidden />
            {target.borrowerName} · {target.tool.name} · {fmtRange(target.startDate, target.endDate)}
          </small>
        </div>
      </div>
      <div className="hand-more">
        <label className="hand-lbl" htmlFor="handover-note">
          <span>Where and how {target.borrowerName} finds you</span>
          <span aria-hidden>
            {note.length}/{NOTE_MAX}
          </span>
        </label>
        <textarea
          id="handover-note"
          className="input"
          rows={1}
          aria-required
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError(null);
          }}
          placeholder="Library on Main St, by the bikes · Blue gate, 14 Palm St"
          data-autofocus
        />
        <div className="hand-safe">
          <ShieldCheck className="lucide" aria-hidden />
          Only {target.borrowerName} sees this. It is deleted when the tool is back.
        </div>
      </div>
      <div className="hand-more">
        <label className="hand-lbl" htmlFor="handover-time">
          <span>Pickup time (optional)</span>
        </label>
        <input id="handover-time" className="input" maxLength={TIME_MAX} value={time} onChange={(e) => setTime(e.target.value)} placeholder="Sat 10 to 12" />
      </div>
      {error ? (
        <div className="err" role="alert">
          <TriangleAlert className="lucide" aria-hidden />
          {error}
        </div>
      ) : null}
      <div className="hand-actions">
        <button type="button" className="btn btn-soft btn-lg" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
          <Check className="lucide" aria-hidden />
          Approve
        </button>
      </div>
    </form>
  );
}
