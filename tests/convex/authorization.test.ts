/** One test per authorization rule. All rules are enforced in Convex functions, not in the UI. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import * as adminModule from "../../convex/admin";
import * as seedModule from "../../convex/seed";
import * as n8nModule from "../../convex/n8n";
import * as outboxModule from "../../convex/outbox";
import { errorCode, listTool, member, pendingLoan, setup } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("public", () => {
  test("listPublic returns only id, name and category, no owner or photos", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    await listTool(maya, "Stand mixer");
    const list = await t.query(api.tools.listPublic, {});
    expect(list).toHaveLength(1);
    expect(Object.keys(list[0]).sort()).toEqual(["_id", "category", "name"]);
    expect(JSON.stringify(list)).not.toContain(maya.id);
  });

  test("listPublic lists the newest tools first (the landing shows the six newest)", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    for (const name of ["Ladder", "Tent", "Mixer"]) await listTool(maya, name);
    const list = await t.query(api.tools.listPublic, {});
    expect(list.map((tool) => tool.name)).toEqual(["Mixer", "Tent", "Ladder"]);
    for (const tool of list) expect(Object.keys(tool).sort()).toEqual(["_id", "category", "name"]);
  });

  test("listPublic hides removed listings", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    await maya.as.mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
  });

  test("signed-out callers get nothing beyond the public list", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    expect(await errorCode(t.query(api.tools.list, {}))).toBe("UNAUTHENTICATED");
    expect(await errorCode(t.query(api.tools.get, { toolId }))).toBe("UNAUTHENTICATED");
    expect(await errorCode(t.mutation(api.tools.create, { name: "Saw", category: "power_tools", condition: "good", description: "" }))).toBe(
      "UNAUTHENTICATED",
    );
    expect(await errorCode(t.mutation(api.loans.request, { toolId, startDate: "2026-11-28", endDate: "2026-11-29" }))).toBe(
      "UNAUTHENTICATED",
    );
    expect(await t.query(api.users.me, {})).toBeNull();
  });

  test("an identity without a stored account is refused", async () => {
    const t = setup();
    const ghost = t.withIdentity({ issuer: "https://clerk.test", subject: "user_ghost", tokenIdentifier: "https://clerk.test|user_ghost" });
    expect(await errorCode(ghost.query(api.loans.myRequests, {}))).toBe("UNAUTHENTICATED");
  });
});

describe("area (coarse location)", () => {
  test("the public list never carries an area, signed-in views carry only the block", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    await maya.as.mutation(api.users.updateProfile, { area: "canal_side" });
    const toolId = await listTool(maya, "Stand mixer");
    const list = await t.query(api.tools.listPublic, {});
    expect(JSON.stringify(list)).not.toMatch(/area|canal_side/);
    const tom = await member(t, "Tom");
    const item = await tom.as.query(api.tools.get, { toolId });
    expect(item?.owner?.area).toBe("canal_side");
    expect(Object.keys(item?.owner ?? {})).not.toEqual(expect.arrayContaining(["address", "lat", "lng", "location"]));
    expect((await tom.as.query(api.users.profile, { userId: maya.id }))?.area).toBe("canal_side");
  });

  test("a member sets only their own area, only from the list of blocks", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    await maya.as.mutation(api.users.updateProfile, { area: "bayview" });
    // There is no argument for whose profile: Tom's call can only change Tom.
    expect(await errorCode(tom.as.mutation(api.users.updateProfile, { area: "old_town", userId: maya.id } as never))).not.toBe("NO_ERROR");
    await tom.as.mutation(api.users.updateProfile, { area: "old_town" });
    expect((await maya.as.query(api.users.me, {}))?.area).toBe("bayview");
    expect((await tom.as.query(api.users.me, {}))?.area).toBe("old_town");
    expect(await errorCode(tom.as.mutation(api.users.updateProfile, { area: "12 Palm Ave" } as never))).not.toBe("NO_ERROR");
    await tom.as.mutation(api.users.updateProfile, { area: null });
    expect((await tom.as.query(api.users.me, {}))?.area).toBeNull();
    expect(await errorCode(t.mutation(api.users.updateProfile, { area: "bayview" }))).toBe("UNAUTHENTICATED");
  });
});

describe("listings", () => {
  test("a user can't edit someone else's tool", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    const toolId = await listTool(maya);
    expect(await errorCode(tom.as.mutation(api.tools.update, { toolId, name: "Mine now" }))).toBe("FORBIDDEN");
    expect((await maya.as.query(api.tools.get, { toolId }))?.name).toBe("Cordless drill");
  });

  test("a user can't delete someone else's tool", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    const toolId = await listTool(maya);
    expect(await errorCode(tom.as.mutation(api.tools.remove, { toolId }))).toBe("FORBIDDEN");
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(1);
  });

  test("the owner can edit and delete their own tool", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    await maya.as.mutation(api.tools.update, { toolId, name: "Drill driver", condition: "like_new" });
    expect((await maya.as.query(api.tools.get, { toolId }))?.name).toBe("Drill driver");
    await maya.as.mutation(api.tools.remove, { toolId });
    expect(await maya.as.query(api.tools.get, { toolId })).toBeNull();
  });

  test("a tool that is lent out can't be deleted by its owner", async () => {
    const t = setup();
    const { owner, toolId, loanId } = await pendingLoan(t);
    await owner.as.mutation(api.loans.approve, { loanId });
    expect(await errorCode(owner.as.mutation(api.tools.remove, { toolId }))).toBe("CONFLICT");
  });

  test("field limits are enforced on create", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const create = (name: string, description = "") =>
      maya.as.mutation(api.tools.create, { name, category: "garden", condition: "good", description });
    expect(await errorCode(create("x"))).toBe("INVALID");
    expect(await errorCode(create("Rake", "a".repeat(501)))).toBe("INVALID");
  });
});

describe("loans", () => {
  test("a user can't borrow their own tool", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    expect(await errorCode(maya.as.mutation(api.loans.request, { toolId, startDate: "2026-11-28", endDate: "2026-11-29" }))).toBe(
      "FORBIDDEN",
    );
  });

  test("a removed tool can't be requested", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    const toolId = await listTool(maya);
    await maya.as.mutation(api.tools.remove, { toolId });
    expect(await errorCode(tom.as.mutation(api.loans.request, { toolId, startDate: "2026-11-28", endDate: "2026-11-29" }))).toBe(
      "NOT_FOUND",
    );
  });

  test("the borrower can't approve or decline their own request", async () => {
    const t = setup();
    const { borrower, loanId } = await pendingLoan(t);
    expect(await errorCode(borrower.as.mutation(api.loans.approve, { loanId }))).toBe("FORBIDDEN");
    expect(await errorCode(borrower.as.mutation(api.loans.decline, { loanId }))).toBe("FORBIDDEN");
  });

  test("a third user can't approve, decline or return a request on someone else's tool", async () => {
    const t = setup();
    const { loanId } = await pendingLoan(t);
    const lea = await member(t, "Lea");
    expect(await errorCode(lea.as.mutation(api.loans.approve, { loanId }))).toBe("NOT_FOUND");
    expect(await errorCode(lea.as.mutation(api.loans.decline, { loanId }))).toBe("NOT_FOUND");
    expect(await errorCode(lea.as.mutation(api.loans.markReturned, { loanId }))).toBe("NOT_FOUND");
    expect(await errorCode(lea.as.mutation(api.loans.cancel, { loanId }))).toBe("NOT_FOUND");
  });

  test("only the borrower can cancel, only the owner can mark returned", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t);
    expect(await errorCode(owner.as.mutation(api.loans.cancel, { loanId }))).toBe("FORBIDDEN");
    await owner.as.mutation(api.loans.approve, { loanId });
    expect(await errorCode(borrower.as.mutation(api.loans.markReturned, { loanId }))).toBe("FORBIDDEN");
    await owner.as.mutation(api.loans.markReturned, { loanId });
    expect((await owner.as.query(api.loans.get, { loanId }))?.status).toBe("returned");
  });

  test("a user can't see other people's loans", async () => {
    const t = setup();
    const { owner, borrower, loanId } = await pendingLoan(t);
    const lea = await member(t, "Lea");
    expect(await lea.as.query(api.loans.get, { loanId })).toBeNull();
    expect(await lea.as.query(api.loans.myRequests, {})).toEqual([]);
    expect(await lea.as.query(api.loans.incoming, {})).toEqual([]);
    expect(await borrower.as.query(api.loans.incoming, {})).toEqual([]);
    expect(await owner.as.query(api.loans.myRequests, {})).toEqual([]);
    expect(await owner.as.query(api.loans.incoming, {})).toHaveLength(1);
    expect(await borrower.as.query(api.loans.myRequests, {})).toHaveLength(1);
  });

  test("member views never contain an e-mail address", async () => {
    const t = setup();
    const { owner, borrower, toolId } = await pendingLoan(t);
    const views = [
      await borrower.as.query(api.users.profile, { userId: owner.id }),
      await borrower.as.query(api.tools.list, {}),
      await borrower.as.query(api.tools.get, { toolId }),
      await borrower.as.query(api.loans.myRequests, {}),
      await owner.as.query(api.loans.incoming, {}),
      await owner.as.query(api.loans.myListings, {}),
    ];
    for (const view of views) expect(JSON.stringify(view)).not.toMatch(/@lendloop\.example/);
  });
});

describe("admin", () => {
  test("a non-admin can't remove listings, set trusted, or read admin views", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    const toolId = await listTool(maya);
    expect(await errorCode(tom.as.mutation(api.tools.adminRemove, { toolId }))).toBe("FORBIDDEN");
    expect(await errorCode(tom.as.mutation(api.admin.setTrustedLender, { userId: tom.id, trusted: true }))).toBe("FORBIDDEN");
    expect(await errorCode(tom.as.query(api.loans.allLoans, {}))).toBe("FORBIDDEN");
    expect(await errorCode(tom.as.query(api.admin.automationHealth, {}))).toBe("FORBIDDEN");
    expect(await errorCode(tom.as.query(api.admin.members, {}))).toBe("FORBIDDEN");
    expect(await errorCode(tom.as.query(api.admin.auditLog, {}))).toBe("FORBIDDEN");
  });

  test("an admin removes any listing: soft delete, pending requests cancelled, audited", async () => {
    const t = setup();
    const { toolId, loanId } = await pendingLoan(t);
    const admin = await member(t, "Ada", { admin: true });
    await admin.as.mutation(api.tools.adminRemove, { toolId, reason: "Not a tool" });
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
    expect((await admin.as.query(api.loans.get, { loanId }))?.status).toBe("cancelled");
    const log = await admin.as.query(api.admin.auditLog, {});
    expect(log.some((e) => e.action === "tool.removed" && e.targetId === toolId && e.actor === "Ada")).toBe(true);
  });

  test("an admin sets and unsets Trusted Lender, audited", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const admin = await member(t, "Ada", { admin: true });
    await admin.as.mutation(api.admin.setTrustedLender, { userId: maya.id, trusted: true });
    expect((await maya.as.query(api.users.me, {}))?.trustedLender).toBe(true);
    await admin.as.mutation(api.admin.setTrustedLender, { userId: maya.id, trusted: false });
    const actions = (await admin.as.query(api.admin.auditLog, {})).map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(["user.trusted_set", "user.trusted_unset", "user.role_granted"]));
  });

  test("an admin sees all loans", async () => {
    const t = setup();
    await pendingLoan(t);
    const admin = await member(t, "Ada", { admin: true });
    expect(await admin.as.query(api.loans.allLoans, {})).toHaveLength(1);
  });

  test("the role can't be set by the client", async () => {
    const t = setup();
    // A token with a role claim changes nothing: roles come only from the database.
    const sneaky = t.withIdentity({
      issuer: "https://clerk.test",
      subject: "user_sneaky",
      tokenIdentifier: "https://clerk.test|user_sneaky",
      givenName: "Sneaky",
      role: "admin",
    } as never);
    await sneaky.mutation(api.users.store, {});
    expect((await sneaky.query(api.users.me, {}))?.role).toBe("user");
    // Public mutations don't accept a role field.
    expect(await errorCode(sneaky.mutation(api.users.updateProfile, { role: "admin" } as never))).not.toBe("NO_ERROR");
    expect((await sneaky.query(api.users.me, {}))?.role).toBe("user");
    // Role changes, seeding and n8n write-backs are internal functions, not reachable from clients.
    expect(adminModule.grantAdmin.isInternal).toBe(true);
    expect(adminModule.revokeAdmin.isInternal).toBe(true);
    for (const fn of [seedModule.run, seedModule.attachMe, seedModule.reset, seedModule.uploadUrls]) expect(fn.isInternal).toBe(true);
    for (const fn of Object.values(n8nModule)) expect(fn.isInternal).toBe(true);
    for (const fn of [outboxModule.deliver, outboxModule.markDelivered, outboxModule.markFailed, outboxModule.load]) {
      expect(fn.isInternal).toBe(true);
    }
  });
});
