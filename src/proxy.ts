import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * Clerk session handling. Signed-out visitors only see the public page and the sign-in page;
 * the app pages send them to sign in. This is navigation, not authorization: every Convex
 * function checks the caller itself, so calling the backend directly gets the same answer.
 */
const isAppRoute = createRouteMatcher([
  "/browse(.*)",
  "/tools(.*)",
  "/members(.*)",
  "/me(.*)",
  "/listings(.*)",
  "/requests(.*)",
  "/incoming(.*)",
  "/admin(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  // The landing stays open to members (they reach it from the account menu). Only the sign-in
  // page sends someone who is already signed in straight into the app.
  if (req.nextUrl.pathname.startsWith("/sign-in")) {
    const { userId } = await auth();
    if (userId) return NextResponse.redirect(new URL("/browse", req.url));
  }
  if (isAppRoute(req)) await auth.protect();
}, { signInUrl: "/sign-in" });

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    "/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
