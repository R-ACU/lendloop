import { expect, test } from "vitest";
import { addDays, daysBetween, isIsoDate, rangesOverlap, todayIso } from "../../convex/lib/dates";
import { loanPhase } from "../../convex/lib/loanPhase";

test("ISO date helpers", () => {
  expect(isIsoDate("2026-02-28")).toBe(true);
  expect(isIsoDate("2026-02-29")).toBe(false);
  expect(isIsoDate("2026-2-28")).toBe(false);
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(daysBetween("2026-11-25", "2026-11-27")).toBe(2);
  expect(todayIso(Date.parse("2026-11-27T23:59:59Z"))).toBe("2026-11-27");
});

test("ranges are inclusive", () => {
  expect(rangesOverlap("2026-11-01", "2026-11-03", "2026-11-03", "2026-11-05")).toBe(true);
  expect(rangesOverlap("2026-11-01", "2026-11-03", "2026-11-04", "2026-11-05")).toBe(false);
});

test("loan phases", () => {
  const today = "2026-11-27";
  const approved = (startDate: string, endDate: string) => loanPhase({ status: "approved", startDate, endDate }, today);
  expect(approved("2026-11-28", "2026-11-30")).toBe("upcoming");
  expect(approved("2026-11-25", "2026-11-27")).toBe("active");
  expect(approved("2026-11-20", "2026-11-26")).toBe("overdue");
  expect(loanPhase({ status: "returned", startDate: "2026-11-20", endDate: "2026-11-26" }, today)).toBe("returned");
});
