import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { logAudit } from "./lib/audit";
import { todayIso } from "./lib/dates";
import { fail } from "./lib/errors";
import { claimImage, deleteFiles, fileUrl } from "./lib/files";
import { adminMutation, publicQuery, userMutation, userQuery } from "./lib/functions";
import { loanPhase } from "./lib/loanPhase";
import { enqueueLoanEvent } from "./lib/outbox";
import { rateLimit } from "./lib/rateLimits";
import { LIMITS, vCategory, vCondition } from "./lib/validators";
import { availability, handoverView, memberLentCount, publicMember, toolSummary } from "./lib/views";

const LIST_LIMIT = 200;

/**
 * Public landing page list. Only `{ _id, name, category }` of listed tools:
 * no owner, no photos (photos can show the inside of someone's home), no availability.
 */
export const listPublic = publicQuery({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").take(LIST_LIMIT);
    return tools
      .filter((tool) => tool.removedAt === undefined)
      .map((tool) => ({ _id: tool._id, name: tool.name, category: tool.category }));
  },
});

/** Browse for signed-in members: every listed tool with availability today, optional category filter. */
export const list = userQuery({
  args: { category: v.optional(vCategory) },
  handler: async (ctx, { category }) => {
    const today = todayIso();
    const tools = category
      ? await ctx.db.query("tools").withIndex("by_category", (q) => q.eq("category", category)).order("desc").take(LIST_LIMIT)
      : await ctx.db.query("tools").order("desc").take(LIST_LIMIT);
    const listed = tools.filter((tool) => tool.removedAt === undefined);
    return await Promise.all(
      listed.map(async (tool) => ({
        ...(await toolSummary(ctx, tool)),
        owner: await publicMember(ctx, tool.ownerId),
        isMine: tool.ownerId === ctx.user._id,
        availability: await availability(ctx, tool._id, today),
      })),
    );
  },
});

/** Item page. Bookings are shown as date ranges only, without who borrows. */
export const get = userQuery({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt !== undefined) return null;
    const today = todayIso();
    const isMine = tool.ownerId === ctx.user._id;
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .collect();
    const returned = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "returned"))
      .collect();
    const mine = (
      await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", ctx.user._id)).collect()
    ).filter((loan) => loan.toolId === toolId && (loan.status === "pending" || loan.status === "approved"));
    const owner = await ctx.db.get(tool.ownerId);

    return {
      _id: tool._id,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
      listedAt: tool.listedAt ?? tool._creationTime,
      photos: await Promise.all(
        tool.photoIds.map(async (id) => ({ url: await fileUrl(ctx, id), ...(isMine ? { storageId: id } : {}) })),
      ),
      owner: owner && {
        ...(await publicMember(ctx, owner))!,
        bio: owner.bio ?? null,
        neighbourhood: owner.neighbourhood,
        area: owner.area ?? null,
        lentCount: await memberLentCount(ctx, owner._id),
      },
      isMine,
      timesLent: approved.length + returned.length,
      availability: await availability(ctx, toolId, today),
      bookings: approved
        .filter((loan) => loan.endDate >= today)
        .map((loan) => ({ start: loan.startDate, end: loan.endDate }))
        .sort((a, b) => a.start.localeCompare(b.start)),
      myLoans: mine.map((loan) => ({
        _id: loan._id,
        status: loan.status,
        phase: loanPhase(loan, today),
        startDate: loan.startDate,
        endDate: loan.endDate,
        // The caller is the borrower of these loans.
        handover: handoverView(loan),
      })),
    };
  },
});

function cleanToolText(fields: { name?: string; description?: string }) {
  const out: { name?: string; description?: string } = {};
  if (fields.name !== undefined) {
    const name = fields.name.trim();
    if (name.length < LIMITS.toolName.min || name.length > LIMITS.toolName.max) {
      fail("INVALID", `Name must be ${LIMITS.toolName.min} to ${LIMITS.toolName.max} characters.`);
    }
    out.name = name;
  }
  if (fields.description !== undefined) {
    const description = fields.description.trim();
    if (description.length > LIMITS.description.max) {
      fail("INVALID", `Description can be at most ${LIMITS.description.max} characters.`);
    }
    out.description = description;
  }
  return out;
}

async function claimPhotos(ctx: MutationCtx, toolId: Id<"tools">, ownerId: Id<"users">, photoIds: Id<"_storage">[]) {
  if (photoIds.length > LIMITS.photosPerTool) fail("INVALID", `At most ${LIMITS.photosPerTool} photos per tool.`);
  if (new Set(photoIds).size !== photoIds.length) fail("INVALID", "Each photo can only be added once.");
  for (const id of photoIds) await claimImage(ctx, id, ownerId, `tool:${toolId}`);
}

async function requireOwnTool(ctx: MutationCtx, toolId: Id<"tools">, userId: Id<"users">): Promise<Doc<"tools">> {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.removedAt !== undefined) fail("NOT_FOUND", "Tool not found.");
  if (tool.ownerId !== userId) fail("FORBIDDEN", "You can only change your own listings.");
  return tool;
}

export const create = userMutation({
  args: {
    name: v.string(),
    category: vCategory,
    condition: vCondition,
    description: v.string(),
    photoIds: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, args) => {
    const { ok } = await rateLimit(ctx, { name: "createTool", key: ctx.user._id });
    if (!ok) fail("RATE_LIMITED", "Too many new listings. Try again later.");
    const text = cleanToolText(args);
    const toolId = await ctx.db.insert("tools", {
      ownerId: ctx.user._id,
      name: text.name!,
      category: args.category,
      condition: args.condition,
      description: text.description!,
      photoIds: [],
    });
    const photoIds = args.photoIds ?? [];
    await claimPhotos(ctx, toolId, ctx.user._id, photoIds);
    await ctx.db.patch(toolId, { photoIds });
    return toolId;
  },
});

/** Edit an own listing. Photos removed from the list are deleted from storage. */
export const update = userMutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(vCategory),
    condition: v.optional(vCondition),
    description: v.optional(v.string()),
    photoIds: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, { toolId, photoIds, ...fields }) => {
    const tool = await requireOwnTool(ctx, toolId, ctx.user._id);
    const patch: Partial<Doc<"tools">> = { ...cleanToolText(fields) };
    if (fields.category !== undefined) patch.category = fields.category;
    if (fields.condition !== undefined) patch.condition = fields.condition;
    if (photoIds !== undefined) {
      await claimPhotos(ctx, toolId, ctx.user._id, photoIds);
      patch.photoIds = photoIds;
    }
    await ctx.db.patch(toolId, patch);
    if (photoIds !== undefined) {
      await deleteFiles(ctx, tool.photoIds.filter((id) => !photoIds.includes(id)));
    }
  },
});

/**
 * Takes a tool off the board: soft delete (loan history stays intact), photos deleted,
 * open requests closed with a notification to each borrower.
 */
async function takeDown(
  ctx: MutationCtx,
  tool: Doc<"tools">,
  actorId: Id<"users">,
  closeAs: "declined" | "cancelled",
) {
  const pending = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
    .collect();
  for (const loan of pending) {
    await ctx.db.patch(loan._id, { status: closeAs, decidedAt: Date.now(), handover: undefined });
    await enqueueLoanEvent(ctx, { ...loan, status: closeAs }, closeAs === "declined" ? "loan.declined" : "loan.cancelled", loan.borrowerId);
  }
  await ctx.db.patch(tool._id, { removedAt: Date.now(), removedBy: actorId, photoIds: [] });
  await deleteFiles(ctx, tool.photoIds);
  return pending.length;
}

/** Owner deletes their own listing. Refused while it is lent out or booked. */
export const remove = userMutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const tool = await requireOwnTool(ctx, toolId, ctx.user._id);
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .first();
    if (approved) fail("CONFLICT", "This tool is lent out or booked. Mark it returned first.");
    await takeDown(ctx, tool, ctx.user._id, "declined");
  },
});

/** Admin removes any listing (moderation). Pending requests are cancelled, the action is audited. */
export const adminRemove = adminMutation({
  args: { toolId: v.id("tools"), reason: v.optional(v.string()) },
  handler: async (ctx, { toolId, reason }) => {
    const tool = await ctx.db.get(toolId);
    if (!tool) fail("NOT_FOUND", "Tool not found.");
    if (tool.removedAt !== undefined) return;
    const cancelled = await takeDown(ctx, tool, ctx.user._id, "cancelled");
    await logAudit(ctx, {
      actorId: ctx.user._id,
      action: "tool.removed",
      targetId: toolId,
      detail: `${cancelled} pending request(s) cancelled${reason ? `; reason: ${reason.trim()}` : ""}`,
    });
  },
});
