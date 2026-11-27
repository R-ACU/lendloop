import { defineRateLimits } from "convex-helpers/server/rateLimit";

const HOUR = 60 * 60 * 1000;

/** Per-user limits. Consumed tokens roll back with the mutation if it fails later. */
export const { rateLimit, checkRateLimit, resetRateLimit } = defineRateLimits({
  borrowRequest: { kind: "fixed window", rate: 10, period: HOUR },
  createTool: { kind: "fixed window", rate: 20, period: HOUR },
  upload: { kind: "fixed window", rate: 40, period: HOUR },
});
