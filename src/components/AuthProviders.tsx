import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { clerkAppearance } from "@/lib/clerkAppearance";

/**
 * Clerk session, the authenticated Convex client and toasts. Only the sign-in page and the
 * signed-in app mount this: the public landing needs none of it, so it does not download
 * Clerk's scripts (about 350 KB) before its first paint.
 */
export function AuthProviders({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider appearance={clerkAppearance} signInUrl="/sign-in" signInFallbackRedirectUrl="/browse" afterSignOutUrl="/">
      <ConvexClientProvider>
        <ToastProvider>{children}</ToastProvider>
      </ConvexClientProvider>
    </ClerkProvider>
  );
}
