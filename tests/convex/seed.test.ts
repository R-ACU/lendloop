/** Seed data: dev-only guard, consistency with the loan rules, and attachMe. */
import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { rangesOverlap } from "../../convex/lib/dates";
import { errorCode, member, setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("seeding refuses without ALLOW_SEED", async () => {
  const t = setup();
  vi.stubEnv("ALLOW_SEED", "");
  expect(await errorCode(t.mutation(internal.seed.run, {}))).toBe("FORBIDDEN");
  expect(await errorCode(t.mutation(internal.seed.attachMe, {}))).toBe("FORBIDDEN");
  expect(await errorCode(t.mutation(internal.seed.reset, {}))).toBe("FORBIDDEN");
});

test("seed data follows the loan rules and sends no webhooks", async () => {
  const t = setup();
  vi.stubEnv("ALLOW_SEED", "true");
  const counts = await t.mutation(internal.seed.run, {});
  expect(counts).toMatchObject({ users: 7, tools: 16 });
  expect(await errorCode(t.mutation(internal.seed.run, {}))).toBe("CONFLICT");

  const loans = await t.run(async (ctx) => await ctx.db.query("loans").collect());
  const approved = loans.filter((l) => l.status === "approved");
  for (const a of approved) {
    expect(a.ownerId).not.toBe(a.borrowerId);
    for (const b of approved) {
      if (a._id !== b._id && a.toolId === b.toolId) expect(rangesOverlap(a.startDate, a.endDate, b.startDate, b.endDate)).toBe(false);
    }
  }
  expect(new Set(loans.map((l) => l.status))).toEqual(new Set(["pending", "approved", "declined", "cancelled", "returned"]));
  expect(await t.query(internal.n8n.overdueLoans, {})).toHaveLength(2);
  expect(await t.run(async (ctx) => (await ctx.db.query("outbox").collect()).length)).toBe(0);
});

test("attachMe hands Alex's tools and loans to the signed-in account", async () => {
  const t = setup();
  vi.stubEnv("ALLOW_SEED", "true");
  await t.mutation(internal.seed.run, {});
  const me = await member(t, "Remo");
  const result = await t.mutation(internal.seed.attachMe, {});
  expect(result.userId).toBe(me.id);
  expect((await me.as.query(api.loans.myListings, {})).map((x) => x.name).sort()).toEqual(
    ["Circular saw", "Extension ladder", "Hand truck", "Pasta machine", "Wheelbarrow"],
  );
  expect(await me.as.query(api.loans.incoming, {})).toHaveLength(2);
  expect((await me.as.query(api.loans.myRequests, {})).length).toBeGreaterThan(0);
  expect(await errorCode(t.mutation(internal.seed.attachMe, {}))).toBe("NOT_FOUND");

  const cleared = await t.mutation(internal.seed.reset, {});
  expect(cleared.seedUsers).toBe(6);
  expect(await me.as.query(api.users.me, {})).not.toBeNull();
});
