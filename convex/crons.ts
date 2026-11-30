import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

/**
 * Public live demo: a fresh board every night. seed:nightly returns at once unless the deployment
 * has DEMO_RESET=true and ALLOW_SEED=true, so local and production deployments are not touched.
 */
crons.daily("demo reset", { hourUTC: 4, minuteUTC: 20 }, internal.seed.nightly, {});

export default crons;
