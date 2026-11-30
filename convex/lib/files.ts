import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "./errors";
import { IMAGE_TYPES, LIMITS } from "./validators";

/** Where an attached file is used: one place only, so replacing it can never break another reference. */
export type FileUsage = "avatar" | "cover" | `tool:${string}`;

/**
 * Validates an uploaded file and claims it for the caller before it is attached:
 * it must exist, be JPEG/PNG/WebP and at most 5 MB, and must not already belong to
 * someone else or be in use elsewhere. Ownership of the target (tool or profile) is
 * checked by the caller.
 */
export async function claimImage(ctx: MutationCtx, storageId: Id<"_storage">, ownerId: Id<"users">, usage: FileUsage) {
  const meta = await ctx.db.system.get(storageId);
  if (!meta) fail("NOT_FOUND", "Upload not found.");
  if (!(IMAGE_TYPES as readonly string[]).includes(meta.contentType ?? "")) {
    fail("INVALID", "Only JPEG, PNG or WebP images are allowed.");
  }
  if (meta.size > LIMITS.maxImageBytes) fail("INVALID", "Images must be 5 MB or smaller.");

  const claim = await ctx.db
    .query("files")
    .withIndex("by_storage", (q) => q.eq("storageId", storageId))
    .unique();
  if (claim && claim.ownerId !== ownerId) fail("FORBIDDEN", "This file belongs to someone else.");
  if (claim && claim.usage !== usage) fail("CONFLICT", "This file is already used elsewhere.");
  if (!claim) await ctx.db.insert("files", { storageId, ownerId, usage });
}

/**
 * Deletes files that are no longer referenced (after a replace or removal) and their claims.
 * Seed photos (table `seedPhotos`) lose only the claim: the nightly demo reset reuses them.
 */
export async function deleteFiles(ctx: MutationCtx, ids: Array<Id<"_storage"> | undefined>) {
  for (const id of ids) {
    if (!id) continue;
    const claim = await ctx.db
      .query("files")
      .withIndex("by_storage", (q) => q.eq("storageId", id))
      .unique();
    if (claim) await ctx.db.delete(claim._id);
    if (await isSeedPhoto(ctx, id)) continue;
    if (await ctx.db.system.get(id)) await ctx.storage.delete(id);
  }
}

export async function fileUrl(ctx: QueryCtx, id: Id<"_storage"> | undefined): Promise<string | null> {
  return id ? await ctx.storage.getUrl(id) : null;
}

export async function isSeedPhoto(ctx: QueryCtx, id: Id<"_storage">): Promise<boolean> {
  return (await ctx.db.query("seedPhotos").withIndex("by_storage", (q) => q.eq("storageId", id)).first()) !== null;
}
