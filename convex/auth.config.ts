import type { AuthConfig } from "convex/server";

/**
 * Clerk issues the JWT (template "convex"); Convex verifies it against the issuer's JWKS.
 * Set the issuer on the deployment, e.g.
 *   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
 * Tokens from any other issuer are rejected, so every signed-in function fails closed.
 */
export default {
  providers: [{ domain: process.env.CLERK_JWT_ISSUER_DOMAIN!, applicationID: "convex" }],
} satisfies AuthConfig;
