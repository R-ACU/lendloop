import { LIMITS } from "../../convex/lib/validators";

/** A loan's handover as owner and borrower get it from Convex. */
export type HandoverView = { note: string; time: string | null };

/** What the owner writes in the approve sheet. */
export type HandoverInput = { note: string; time?: string };

export const HANDOVER_NOTE_MAX = LIMITS.handoverNote.max;
export const HANDOVER_TIME_MAX = LIMITS.handoverTime.max;

/** "Library on Main St, by the bike racks · Sat 10 to 12" */
export function handoverLine(h: { note: string; time?: string | null }): string {
  return h.time ? `${h.note} · ${h.time}` : h.note;
}
