"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexQueryCacheProvider } from "convex-helpers/react/cache/provider";
import type { ReactNode } from "react";

const url = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not set (see .env.example).");
const convex = new ConvexReactClient(url);

/**
 * Convex client that sends the Clerk session token (JWT template "convex") with every call.
 * The query cache keeps subscriptions alive for a few minutes after a view unmounts, so a
 * view you come back to shows its data at once and refreshes in the background.
 */
export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <ConvexQueryCacheProvider expiration={5 * 60_000}>{children}</ConvexQueryCacheProvider>
    </ConvexProviderWithClerk>
  );
}
