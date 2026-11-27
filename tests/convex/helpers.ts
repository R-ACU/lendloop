/**
 * Test harness for Convex functions (convex-test runs them in-process against an in-memory DB).
 * Time is faked so scheduled outbox deliveries only run when a test advances the clock.
 */
import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";

export const modules = import.meta.glob("../../convex/**/*.ts");

/** Fixed "now": 2026-11-27 10:00 UTC, so today is 2026-11-27. */
export const NOW = new Date("2026-11-27T10:00:00Z");
export const TODAY = "2026-11-27";

export function day(offset: number): string {
  return new Date(Date.parse(`${TODAY}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
}

export function setup() {
  vi.useFakeTimers({ now: NOW, toFake: ["Date", "setTimeout", "clearTimeout"] });
  return convexTest(schema, modules);
}

export type T = ReturnType<typeof setup>;

export async function member(t: T, firstName: string, options: { admin?: boolean } = {}) {
  const subject = `user_${firstName.toLowerCase()}`;
  const as = t.withIdentity({
    issuer: "https://clerk.test",
    subject,
    tokenIdentifier: `https://clerk.test|${subject}`,
    givenName: firstName,
    email: `${firstName.toLowerCase()}@lendloop.example`,
  });
  const id = (await as.mutation(api.users.store, {})) as Id<"users">;
  if (options.admin) await t.mutation(internal.admin.grantAdmin, { userId: id });
  return { id, as, firstName };
}

export type Member = Awaited<ReturnType<typeof member>>;

export async function listTool(owner: Member, name = "Cordless drill") {
  return await owner.as.mutation(api.tools.create, {
    name,
    category: "power_tools",
    condition: "good",
    description: "18 V drill with two batteries.",
  });
}

/** Lender with a tool, a borrower and a pending request from the borrower. */
export async function pendingLoan(t: T, start = day(1), end = day(3)) {
  const owner = await member(t, "Maya");
  const borrower = await member(t, "Tom");
  const toolId = await listTool(owner);
  const loanId = await borrower.as.mutation(api.loans.request, { toolId, startDate: start, endDate: end });
  return { owner, borrower, toolId, loanId };
}

/** Error code from a ConvexError thrown by `fail()`. */
export async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const data = (error as { data?: unknown }).data;
    if (data && typeof data === "object" && "code" in data) return String((data as { code: string }).code);
    if (typeof data === "string") {
      try {
        return JSON.parse(data).code ?? "UNKNOWN";
      } catch {
        return "UNKNOWN";
      }
    }
    return `THROWN: ${(error as Error).message}`;
  }
  return "NO_ERROR";
}
