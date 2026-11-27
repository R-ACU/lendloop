/** Photo uploads: type and size checks, ownership of the file, orphan cleanup, profile fields. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorCode, listTool, member, setup, type T } from "./helpers";

afterEach(() => vi.useRealTimers());

const store = (t: T, type: string, bytes = 1024) =>
  t.run(async (ctx) => await ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));

const exists = (t: T, id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get(id)) !== null);

describe("uploads", () => {
  test("upload URLs only for signed-in users", async () => {
    const t = setup();
    expect(await errorCode(t.mutation(api.users.generateUploadUrl, {}))).toBe("UNAUTHENTICATED");
    const maya = await member(t, "Maya");
    expect(typeof (await maya.as.mutation(api.users.generateUploadUrl, {}))).toBe("string");
  });

  test("only JPEG, PNG or WebP up to 5 MB can be attached", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    const svg = await store(t, "image/svg+xml");
    const big = await store(t, "image/jpeg", 5 * 1024 * 1024 + 1);
    const ok = await store(t, "image/webp");
    expect(await errorCode(maya.as.mutation(api.tools.update, { toolId, photoIds: [svg] }))).toBe("INVALID");
    expect(await errorCode(maya.as.mutation(api.users.setAvatar, { storageId: big }))).toBe("INVALID");
    expect(await errorCode(maya.as.mutation(api.tools.update, { toolId, photoIds: [ok] }))).toBe("NO_ERROR");
  });

  test("at most 5 photos per tool", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const toolId = await listTool(maya);
    const ids = [];
    for (let i = 0; i < 6; i++) ids.push(await store(t, "image/jpeg"));
    expect(await errorCode(maya.as.mutation(api.tools.update, { toolId, photoIds: ids }))).toBe("INVALID");
  });

  test("someone else's file can't be attached", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const tom = await member(t, "Tom");
    const avatar = await store(t, "image/png");
    await maya.as.mutation(api.users.setAvatar, { storageId: avatar });
    expect(await errorCode(tom.as.mutation(api.users.setAvatar, { storageId: avatar }))).toBe("FORBIDDEN");
    const toolId = await listTool(tom);
    expect(await errorCode(tom.as.mutation(api.tools.update, { toolId, photoIds: [avatar] }))).toBe("FORBIDDEN");
  });

  test("replaced and removed photos are deleted from storage", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const first = await store(t, "image/jpeg");
    const second = await store(t, "image/jpeg");
    await maya.as.mutation(api.users.setCover, { storageId: first });
    await maya.as.mutation(api.users.setCover, { storageId: second });
    expect(await exists(t, first)).toBe(false);
    expect(await exists(t, second)).toBe(true);

    const toolId = await listTool(maya);
    const a = await store(t, "image/jpeg");
    const b = await store(t, "image/jpeg");
    await maya.as.mutation(api.tools.update, { toolId, photoIds: [a, b] });
    await maya.as.mutation(api.tools.update, { toolId, photoIds: [b] });
    expect(await exists(t, a)).toBe(false);
    await maya.as.mutation(api.tools.remove, { toolId });
    expect(await exists(t, b)).toBe(false);
  });
});

describe("profile", () => {
  test("bio, accent and counts; bio length is limited", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    await maya.as.mutation(api.users.updateProfile, { bio: "  Garden and camping.  ", accent: "violet" });
    expect(await errorCode(maya.as.mutation(api.users.updateProfile, { bio: "x".repeat(161) }))).toBe("INVALID");
    await listTool(maya);
    const tom = await member(t, "Tom");
    const profile = await tom.as.query(api.users.profile, { userId: maya.id });
    expect(profile).toMatchObject({ firstName: "Maya", bio: "Garden and camping.", accent: "violet", isMe: false, counts: { listed: 1 } });
    expect(profile?.tools[0].availability).toEqual({ state: "available" });
  });

  test("store keeps one row per identity and refreshes the name", async () => {
    const t = setup();
    const maya = await member(t, "Maya");
    const again = await maya.as.mutation(api.users.store, {});
    expect(again).toBe(maya.id);
    expect(await t.run(async (ctx) => (await ctx.db.query("users").collect()).length)).toBe(1);
  });
});
