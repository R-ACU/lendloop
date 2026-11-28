/** First-run flow: users.completeOnboarding sets block, first name and onboardedAt, for the caller only. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { errorCode, member, setup } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("onboarding", () => {
  test("a new account is not onboarded; completing it sets block, name and time on the caller's row only", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    expect((await maya.as.query(api.users.me, {}))?.onboardedAt).toBeNull();

    await maya.as.mutation(api.users.completeOnboarding, { area: "bayview", firstName: "  Maya  Lou " });
    const me = await maya.as.query(api.users.me, {});
    expect(me?.area).toBe("bayview");
    expect(me?.firstName).toBe("Maya Lou");
    expect(me?.onboardedAt).toBeGreaterThanOrEqual(Date.parse("2026-11-27T10:00:00Z"));

    const other = await tom.as.query(api.users.me, {});
    expect(other?.onboardedAt).toBeNull();
    expect(other?.area).toBeNull();
    expect(other?.firstName).toBe("Tom");
  });

  test("there is no way to name another member: the mutation takes no user argument", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    const call = maya.as.mutation(api.users.completeOnboarding, { area: "bayview", firstName: "Hacked", userId: tom.id } as never);
    expect(await errorCode(call)).toMatch(/^THROWN/);
    expect((await tom.as.query(api.users.me, {}))?.firstName).toBe("Tom");
  });

  test("signed-out callers are refused; the block must be one of the six; the name must be 1 to 40 characters", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    expect(await errorCode(t.mutation(api.users.completeOnboarding, { area: "bayview", firstName: "Maya" }))).toBe("UNAUTHENTICATED");
    expect(await errorCode(maya.as.mutation(api.users.completeOnboarding, { area: "12 Palm St", firstName: "Maya" } as never))).toMatch(/^THROWN/);
    expect(await errorCode(maya.as.mutation(api.users.completeOnboarding, { area: "bayview", firstName: "   " }))).toBe("INVALID");
    expect(await errorCode(maya.as.mutation(api.users.completeOnboarding, { area: "bayview", firstName: "x".repeat(41) }))).toBe("INVALID");
    expect((await maya.as.query(api.users.me, {}))?.onboardedAt).toBeNull();
  });

  test("after onboarding, signing in again keeps the chosen first name", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    await maya.as.mutation(api.users.completeOnboarding, { area: "old_town", firstName: "Mya" });
    await maya.as.mutation(api.users.store, {});
    expect((await maya.as.query(api.users.me, {}))?.firstName).toBe("Mya");
  });
});
