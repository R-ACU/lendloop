import {
  AlarmClock,
  Bell,
  MailCheck,
  MailWarning,
  RotateCw,
  TriangleAlert,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import { ago, fmtStamp } from "./dates";

/** One automation event of a loan, as Convex returns it (`loanActivity`). */
export type Activity = {
  kind: "request_notification" | "overdue_reminder" | "delivery_failed" | "workflow_error";
  status: "queued" | "sent" | "failed" | "retried";
  at: number;
  attempt: number;
};

export type Tone = "ok" | "fail" | "sched" | "";

export type ActivityView = { label: string; Icon: LucideIcon; tone: Tone; when: string; sentence: string };

/** Short label, icon and tone for an automation event: "Reminder sent", "Delivery failed", ... */
export function describeActivity(a: Activity, now = Date.now()): ActivityView {
  const when = fmtStamp(a.at);
  const rel = ago(a.at, now);
  switch (a.kind) {
    case "overdue_reminder":
      if (a.status === "failed") return { label: "Reminder failed", Icon: MailWarning, tone: "fail", when, sentence: `Reminder failed ${rel}` };
      return { label: "Reminder sent", Icon: AlarmClock, tone: "ok", when, sentence: `Reminder sent ${rel}` };
    case "delivery_failed":
      if (a.status === "retried") return { label: "Failed, retried", Icon: RotateCw, tone: "fail", when, sentence: `Delivery failed ${rel}, retried` };
      return { label: "Delivery failed", Icon: MailWarning, tone: "fail", when, sentence: `Delivery failed ${rel}` };
    case "workflow_error":
      return { label: "Workflow error", Icon: TriangleAlert, tone: "fail", when, sentence: `Workflow error ${rel}` };
    case "request_notification":
    default:
      if (a.status === "sent") return { label: "Notified", Icon: Bell, tone: "ok", when, sentence: `Notified ${rel}` };
      if (a.status === "retried") return { label: "Retried, sent", Icon: MailCheck, tone: "ok", when, sentence: `Notified ${rel} after a retry` };
      if (a.status === "failed") return { label: "Not delivered", Icon: MailWarning, tone: "fail", when, sentence: `Notification failed ${rel}` };
      return { label: "Queued", Icon: Webhook, tone: "sched", when, sentence: `Notification queued ${rel}` };
  }
}

/** Newest first in, oldest first out (left to right on a timeline). */
export function chronological(list: Activity[]): Activity[] {
  return [...list].sort((a, b) => a.at - b.at);
}

export function hasFailure(list: Activity[]): boolean {
  return list.some((a) => a.kind === "delivery_failed" || a.kind === "workflow_error" || a.status === "failed");
}
