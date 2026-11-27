"use client";

import { useQuery as useCachedQuery } from "convex-helpers/react/cache/hooks";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { createContext, useContext, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { useStoreUser } from "./useStoreUser";

export type Me = NonNullable<FunctionReturnType<typeof api.users.me>>;

type Session = { ready: boolean; loading: boolean; me: Me | null | undefined };

const SessionContext = createContext<Session>({ ready: false, loading: true, me: undefined });

/**
 * Stores the signed-in account in Convex once (users.store) and shares "me" with every view.
 * Signed-in queries wait for `ready`, because they need the stored row.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { isReady, isLoading } = useStoreUser();
  const me = useCachedQuery(api.users.me, isReady ? {} : "skip");
  return <SessionContext.Provider value={{ ready: isReady, loading: isLoading, me }}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  return useContext(SessionContext);
}

/**
 * A signed-in query with the shared cache: skipped until the account is stored, then kept
 * alive for a few minutes after the view unmounts, so coming back shows data at once.
 */
export function useAppQuery<Q extends FunctionReference<"query">>(
  query: Q,
  args: FunctionArgs<Q> | "skip" = {} as FunctionArgs<Q>,
): FunctionReturnType<Q> | undefined {
  const { ready } = useSession();
  // The cache hook takes the same arguments as convex/react's useQuery.
  return useCachedQuery(query, (ready && args !== "skip" ? args : "skip") as never) as FunctionReturnType<Q> | undefined;
}
