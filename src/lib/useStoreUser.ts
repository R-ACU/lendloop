"use client";

import { useConvexAuth, useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

/**
 * Creates or refreshes the caller's `users` row once Convex has accepted the Clerk token.
 * Signed-in queries (userQuery) need that row, so gate them on `isReady`.
 */
export function useStoreUser() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const [userId, setUserId] = useState<Id<"users"> | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    store().then((id) => {
      if (!cancelled) setUserId(id);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, store]);

  const signedIn = isAuthenticated && userId !== null;
  return { isLoading: isLoading || (isAuthenticated && userId === null), isReady: signedIn, userId: signedIn ? userId : null };
}
