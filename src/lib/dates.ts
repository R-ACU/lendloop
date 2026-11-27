/**
 * Loan dates are ISO calendar days in UTC (`YYYY-MM-DD`), the same as in Convex.
 * Everything here works on those strings, so the UI and the server agree on "today".
 */
const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const WD2 = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function todayIso(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function parseIso(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function addDays(iso: string, days: number): string {
  return new Date(parseIso(iso).getTime() + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / DAY);
}

/** Monday of the week that contains `iso`. */
export function mondayOf(iso: string): string {
  const weekday = (parseIso(iso).getUTCDay() + 6) % 7;
  return addDays(iso, -weekday);
}

export function dayOfMonth(iso: string): number {
  return parseIso(iso).getUTCDate();
}

export function weekday2(iso: string): string {
  return WD2[parseIso(iso).getUTCDay()];
}

/** "Nov 30" */
export function fmtDay(iso: string): string {
  const d = parseIso(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "Nov 30 – Dec 2", "Dec 5 – 6", "Dec 5" */
export function fmtRange(start: string, end: string): string {
  if (start === end) return fmtDay(start);
  const a = parseIso(start);
  const b = parseIso(end);
  if (a.getUTCMonth() === b.getUTCMonth()) return `${fmtDay(start)} – ${b.getUTCDate()}`;
  return `${fmtDay(start)} – ${fmtDay(end)}`;
}

/** Days of a range, inclusive. */
export function rangeDays(start: string, end: string): number {
  return daysBetween(start, end) + 1;
}

/** "Nov 30" from a millisecond timestamp. */
export function fmtStamp(ms: number): string {
  return fmtDay(todayIso(ms));
}

/** "2h", "5h", "1d", "3w": compact age for activity lists. */
export function ageShort(ms: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - ms) / 60_000));
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days}d`;
  return `${Math.round(days / 7)}w`;
}

/** "just now", "3 hours ago", "2 days ago": for "Reminder sent 2 days ago". */
export function ago(ms: number, now = Date.now()): string {
  const minutes = Math.round((now - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return fmtStamp(ms);
}

export function yearOf(ms: number): number {
  return new Date(ms).getUTCFullYear();
}
