import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { fail } from "./lib/errors";
import { claimImage, deleteFiles, fileUrl } from "./lib/files";
import { getCurrentUser, userMutation, userQuery } from "./lib/functions";
import { rateLimit } from "./lib/rateLimits";
import { todayIso } from "./lib/dates";
import { LIMITS, vAccent, vArea } from "./lib/validators";
import { availability, publicMember, timesLent, toolSummary } from "./lib/views";

export const NEIGHBOURHOOD = "Palmetto Park";

function cleanFirstName(raw: string | undefined): string {
  const name = (raw ?? "").trim().split(/\s+/)[0]?.slice(0, 40);
  return name || "Neighbour";
}

/**
 * Creates or refreshes the caller's row from the verified identity. Called by the client
 * once after sign-in. Role and trust are never taken from the client or the token.
 */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) fail("UNAUTHENTICATED", "Sign in to continue.");
    const firstName = cleanFirstName(identity.givenName ?? identity.name ?? identity.nickname);
    const email = identity.email;

    const existing = await getCurrentUser(ctx);
    if (existing) {
      // After onboarding the first name is the member's own choice; only the e-mail follows Clerk.
      const name = existing.onboardedAt === undefined ? firstName : existing.firstName;
      if (existing.firstName !== name || existing.email !== email) {
        await ctx.db.patch(existing._id, { firstName: name, email });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      firstName,
      email,
      role: "user",
      trustedLender: false,
      accent: "teal",
      neighbourhood: NEIGHBOURHOOD,
    });
  },
});

/** The caller's own account, or null when signed out / not stored yet. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return {
      _id: user._id,
      firstName: user.firstName,
      email: user.email ?? null,
      role: user.role,
      trustedLender: user.trustedLender,
      bio: user.bio ?? null,
      accent: user.accent,
      neighbourhood: user.neighbourhood,
      area: user.area ?? null,
      avatarUrl: await fileUrl(ctx, user.avatarId),
      coverUrl: await fileUrl(ctx, user.coverId),
      memberSince: Math.min(user._creationTime, user.onboardedAt ?? Infinity),
      onboardedAt: user.onboardedAt ?? null,
    };
  },
});

/**
 * Finishes the first-run flow for the caller's own row: their block (one of six, validated as
 * an enum) and the first name others see. There is no user argument, so nobody can onboard
 * someone else; the profile photo goes through setAvatar as usual.
 */
export const completeOnboarding = userMutation({
  args: { area: vArea, firstName: v.string() },
  handler: async (ctx, { area, firstName }) => {
    const name = firstName.trim().replace(/\s+/g, " ");
    if (!name) fail("INVALID", "Tell your neighbours your first name.");
    if (name.length > LIMITS.firstName.max) fail("INVALID", `A first name can be at most ${LIMITS.firstName.max} characters.`);
    await ctx.db.patch(ctx.user._id, { area, firstName: name, onboardedAt: Date.now() });
  },
});

/** A member page: public profile fields, their listed tools and counts. Never the e-mail. */
export const profile = userQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const member = await ctx.db.get(userId);
    if (!member) return null;
    const today = todayIso();
    const tools = (await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", userId)).collect()).filter(
      (t) => t.removedAt === undefined,
    );
    const asOwner = await ctx.db.query("loans").withIndex("by_owner", (q) => q.eq("ownerId", userId)).collect();
    const asBorrower = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", userId)).collect();
    const counted = (status: string) => status === "approved" || status === "returned";
    return {
      _id: member._id,
      firstName: member.firstName,
      bio: member.bio ?? null,
      accent: member.accent,
      neighbourhood: member.neighbourhood,
      area: member.area ?? null,
      trustedLender: member.trustedLender,
      avatarUrl: await fileUrl(ctx, member.avatarId),
      coverUrl: await fileUrl(ctx, member.coverId),
      // Seed neighbours joined before their row was written (onboardedAt is backdated).
      memberSince: Math.min(member._creationTime, member.onboardedAt ?? Infinity),
      isMe: member._id === ctx.user._id,
      counts: {
        listed: tools.length,
        lent: asOwner.filter((l) => counted(l.status)).length,
        borrowed: asBorrower.filter((l) => counted(l.status)).length,
      },
      tools: await Promise.all(
        tools.map(async (tool) => ({
          ...(await toolSummary(ctx, tool)),
          availability: await availability(ctx, tool._id, today),
          timesLent: await timesLent(ctx, tool._id),
        })),
      ),
      recentlyLent: await recentlyLent(ctx, asOwner),
    };
  },
});

/** The last four loans of a member's tools (approved or returned): tool, borrower's first name and photo, start day. */
async function recentlyLent(ctx: QueryCtx, asOwner: Doc<"loans">[]) {
  const recent = asOwner
    .filter((loan) => loan.status === "approved" || loan.status === "returned")
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .slice(0, 4);
  const rows = await Promise.all(
    recent.map(async (loan) => {
      const tool = await ctx.db.get(loan.toolId);
      if (!tool || tool.removedAt !== undefined) return null;
      const borrower = await publicMember(ctx, loan.borrowerId);
      if (!borrower) return null;
      return { _id: loan._id, startDate: loan.startDate, tool: await toolSummary(ctx, tool), borrower };
    }),
  );
  return rows.filter((row) => row !== null);
}

/** Edits the caller's own profile only: bio, page accent and the coarse area (null clears it). */
export const updateProfile = userMutation({
  args: {
    bio: v.optional(v.union(v.string(), v.null())),
    accent: v.optional(vAccent),
    area: v.optional(v.union(vArea, v.null())),
  },
  handler: async (ctx, { bio, accent, area }) => {
    const patch: { bio?: string | undefined; accent?: typeof accent; area?: NonNullable<typeof area> | undefined } = {};
    if (area !== undefined) patch.area = area ?? undefined;
    if (bio !== undefined) {
      const trimmed = bio?.trim() ?? "";
      if (trimmed.length > LIMITS.bio.max) fail("INVALID", `Bio can be at most ${LIMITS.bio.max} characters.`);
      patch.bio = trimmed || undefined;
    }
    if (accent !== undefined) patch.accent = accent;
    await ctx.db.patch(ctx.user._id, patch);
  },
});

/** Short-lived upload URL, signed-in users only. The file is validated when it is attached. */
export const generateUploadUrl = userMutation({
  args: {},
  handler: async (ctx) => {
    const { ok } = await rateLimit(ctx, { name: "upload", key: ctx.user._id });
    if (!ok) fail("RATE_LIMITED", "Too many uploads. Try again later.");
    return await ctx.storage.generateUploadUrl();
  },
});

const vImageOrNull = v.union(v.id("_storage"), v.null());

/** Sets or clears the caller's avatar. The replaced file is deleted. */
export const setAvatar = userMutation({
  args: { storageId: vImageOrNull },
  handler: async (ctx, { storageId }) => {
    if (storageId) await claimImage(ctx, storageId, ctx.user._id, "avatar");
    const previous = ctx.user.avatarId;
    await ctx.db.patch(ctx.user._id, { avatarId: storageId ?? undefined });
    if (previous && previous !== storageId) await deleteFiles(ctx, [previous]);
  },
});

/** Sets or clears the caller's cover photo. The replaced file is deleted. */
export const setCover = userMutation({
  args: { storageId: vImageOrNull },
  handler: async (ctx, { storageId }) => {
    if (storageId) await claimImage(ctx, storageId, ctx.user._id, "cover");
    const previous = ctx.user.coverId;
    await ctx.db.patch(ctx.user._id, { coverId: storageId ?? undefined });
    if (previous && previous !== storageId) await deleteFiles(ctx, [previous]);
  },
});
