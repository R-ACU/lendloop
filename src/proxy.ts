import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk session handling for every page and API route. Authorization itself lives in
 * Convex functions; this only makes the session available to the app.
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    "/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
