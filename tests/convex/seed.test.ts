/** Seed data: dev-only guard, consistency with the loan rules, and attachMe. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { rangesOverlap } from "../../convex/lib/dates";
import { errorCode, listTool, member, setup, type T } from "./helpers";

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
  expect(counts).toMatchObject({ users: 7, tools: 18 });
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
  expect(await me.as.query(api.loans.incoming, {})).toHaveLength(4);
  expect((await me.as.query(api.loans.myRequests, {})).length).toBeGreaterThan(0);
  expect(await errorCode(t.mutation(internal.seed.attachMe, {}))).toBe("NOT_FOUND");

  const cleared = await t.mutation(internal.seed.reset, {});
  expect(cleared.seedUsers).toBe(6);
  expect(await me.as.query(api.users.me, {})).not.toBeNull();
});

describe("nightly demo reset", () => {
  const store = (t: T) => t.run(async (ctx) => await ctx.storage.store(new Blob([new Uint8Array(1024)], { type: "image/webp" })));
  const exists = (t: T, id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get(id)) !== null);
  const count = (t: T, table: "loans" | "tools" | "seedPhotos") => t.run(async (ctx) => (await ctx.db.query(table).collect()).length);

  test("does nothing unless DEMO_RESET and ALLOW_SEED are both true", async () => {
    const t = setup();
    vi.stubEnv("ALLOW_SEED", "true");
    await t.mutation(internal.seed.run, {});
    const loans = await count(t, "loans");
    await t.run(async (ctx) => {
      const loan = (await ctx.db.query("loans").first())!;
      await ctx.db.delete(loan._id);
    });

    for (const [demoReset, allowSeed] of [["", "true"], ["true", ""], ["1", "true"], ["", ""]]) {
      vi.stubEnv("DEMO_RESET", demoReset);
      vi.stubEnv("ALLOW_SEED", allowSeed);
      const result = await t.mutation(internal.seed.nightly, {});
      expect(result).toHaveProperty("skipped");
      expect(await count(t, "loans")).toBe(loans - 1);
    }

    vi.stubEnv("DEMO_RESET", "true");
    vi.stubEnv("ALLOW_SEED", "true");
    expect(await t.mutation(internal.seed.nightly, {})).toMatchObject({ users: 7, tools: 18, loans });
  });

  test("reseeds with the stored photos and hands the personas back to the demo accounts", async () => {
    const t = setup();
    vi.stubEnv("ALLOW_SEED", "true");
    const photos = { "people/alex": await store(t), "covers/garage": await store(t), "items/circular-saw": await store(t), "people/sam": await store(t) };
    await t.mutation(internal.seed.run, { photos });
    const alex = await member(t, "Remo");
    const sam = await member(t, "Kim");
    await t.mutation(internal.admin.grantAdmin, { userId: alex.id });
    await t.mutation(internal.seed.attachMe, { email: "remo@lendloop.example" });
    await t.mutation(internal.seed.attachMe, { email: "kim@lendloop.example", persona: "sam" });

    // A visitor on the demo accounts: new name, bio and photo, a new listing, a seed photo removed.
    const own = await store(t);
    await alex.as.mutation(api.users.setAvatar, { storageId: own });
    await alex.as.mutation(api.users.updateProfile, { bio: "Changed by a visitor", accent: "violet" });
    const saw = (await alex.as.query(api.loans.myListings, {})).find((x) => x.name === "Circular saw")!;
    await alex.as.mutation(api.tools.update, { toolId: saw._id, photoIds: [] });
    await listTool(alex, "Visitor's tool");
    expect(await exists(t, photos["people/alex"])).toBe(true);
    expect(await exists(t, photos["items/circular-saw"])).toBe(true);

    vi.stubEnv("DEMO_RESET", "true");
    vi.stubEnv("DEMO_ACCOUNTS", "alex=remo@lendloop.example, sam=KIM@lendloop.example");
    const result = await t.mutation(internal.seed.nightly, {});
    expect(result).toMatchObject({ users: 7, tools: 18, photos: 4, attached: { alex: true, sam: true } });

    const me = (await alex.as.query(api.users.me, {}))!;
    expect(me).toMatchObject({ firstName: "Alex", role: "admin", accent: "teal", bio: "Weekend woodworker. Ask me about the saw.", area: "old_town" });
    expect(me.avatarUrl).not.toBeNull();
    expect(me.onboardedAt).not.toBeNull();
    expect(await exists(t, own)).toBe(false);
    for (const id of Object.values(photos)) expect(await exists(t, id)).toBe(true);
    expect((await alex.as.query(api.loans.myListings, {})).map((x) => x.name).sort()).toEqual(
      ["Circular saw", "Extension ladder", "Hand truck", "Pasta machine", "Wheelbarrow"],
    );
    expect((await sam.as.query(api.users.me, {}))!.firstName).toBe("Sam");
    expect((await sam.as.query(api.loans.myRequests, {})).length).toBeGreaterThan(0);

    // Every photo has exactly one claim, so it can be reused the next night (and the one after).
    await t.mutation(internal.seed.nightly, {});
    const claims = await t.run(async (ctx) => (await ctx.db.query("files").collect()).map((f) => f.storageId));
    expect(new Set(claims).size).toBe(claims.length);
    expect(await count(t, "seedPhotos")).toBe(4);
    expect(await count(t, "tools")).toBe(18);
  });

  test("a demo account that never signed in is skipped, the board is still reset", async () => {
    const t = setup();
    vi.stubEnv("ALLOW_SEED", "true");
    vi.stubEnv("DEMO_RESET", "true");
    vi.stubEnv("DEMO_ACCOUNTS", "alex=nobody@lendloop.example,mallory=x@lendloop.example");
    expect(await t.mutation(internal.seed.nightly, {})).toMatchObject({ users: 7, attached: { alex: false } });
  });

  test("seed:reset deletes the stored seed photos as well", async () => {
    const t = setup();
    vi.stubEnv("ALLOW_SEED", "true");
    const photo = await store(t);
    await t.mutation(internal.seed.run, { photos: { "items/circular-saw": photo } });
    await t.mutation(internal.seed.reset, {});
    expect(await exists(t, photo)).toBe(false);
    expect(await count(t, "seedPhotos")).toBe(0);
  });
});
