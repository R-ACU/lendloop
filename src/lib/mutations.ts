"use client";

import type { OptimisticLocalStore } from "convex/browser";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

/**
 * Mutations with optimistic updates where Convex makes it easy: the local result changes at
 * once and Convex replaces it with the server result (or rolls it back on an error).
 */

export function useDecide() {
  const drop = (store: OptimisticLocalStore, loanId: Id<"loans">) => {
    const incoming = store.getQuery(api.loans.incoming, {});
    if (incoming) store.setQuery(api.loans.incoming, {}, incoming.filter((r) => r._id !== loanId));
  };
  const approve = useMutation(api.loans.approve).withOptimisticUpdate((store, { loanId }) => drop(store, loanId));
  const decline = useMutation(api.loans.decline).withOptimisticUpdate((store, { loanId }) => drop(store, loanId));
  return { approve, decline };
}

export function useCancelRequest() {
  return useMutation(api.loans.cancel).withOptimisticUpdate((store, { loanId }) => {
    const mine = store.getQuery(api.loans.myRequests, {});
    if (mine) {
      store.setQuery(
        api.loans.myRequests,
        {},
        mine.map((loan) => (loan._id === loanId ? { ...loan, status: "cancelled" as const, phase: "cancelled" as const } : loan)),
      );
    }
  });
}

export function useMarkReturned() {
  return useMutation(api.loans.markReturned).withOptimisticUpdate((store, { loanId }) => {
    const listings = store.getQuery(api.loans.myListings, {});
    if (listings) {
      store.setQuery(
        api.loans.myListings,
        {},
        listings.map((tool) => ({ ...tool, loans: tool.loans.filter((loan) => loan._id !== loanId) })),
      );
    }
  });
}

export function useSetTrusted() {
  return useMutation(api.admin.setTrustedLender).withOptimisticUpdate((store, { userId, trusted }) => {
    const members = store.getQuery(api.admin.members, {});
    if (members) store.setQuery(api.admin.members, {}, members.map((m) => (m._id === userId ? { ...m, trustedLender: trusted } : m)));
  });
}

export function useAdminRemove() {
  return useMutation(api.tools.adminRemove).withOptimisticUpdate((store, { toolId }) => {
    const all = store.getQuery(api.tools.list, {});
    if (all) store.setQuery(api.tools.list, {}, all.filter((t) => t._id !== toolId));
  });
}

export function useRemoveTool() {
  return useMutation(api.tools.remove);
}

/** Uploads one image to Convex storage and returns its storage id. */
export function useUpload() {
  const generateUploadUrl = useMutation(api.users.generateUploadUrl);
  return async (file: File): Promise<Id<"_storage">> => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Use a JPEG, PNG or WebP photo.");
    if (file.size > 5 * 1024 * 1024) throw new Error("Photos can be at most 5 MB.");
    const url = await generateUploadUrl();
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
    if (!res.ok) throw new Error("Upload failed. Try again.");
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
    return storageId;
  };
}
