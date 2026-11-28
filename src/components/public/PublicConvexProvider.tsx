"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";

const url = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not set (see .env.example).");
const convex = new ConvexReactClient(url);

/**
 * Convex without a session, for the public landing. It only calls `tools.listPublic`, which is a
 * public query returning names and categories; no token is ever sent from this page.
 */
export function PublicConvexProvider({ children }: { children: ReactNode }) {
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
