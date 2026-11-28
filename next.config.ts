import type { NextConfig } from "next";

// Baseline headers for every response. A Content-Security-Policy is not set yet: Clerk and
// Convex need a tuned allowlist (see docs/PRODUCTION.md).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Landing and sign-in photos: AVIF first, WebP as fallback, sized per viewport by next/image.
  images: { formats: ["image/avif", "image/webp"], qualities: [55, 65, 70, 75], deviceSizes: [640, 750, 828, 1080, 1280, 1440, 1920, 2560] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // The stylesheet (about 24 KB gzipped) ships inside the HTML: on slow mobile links this saves a
  // full round trip before the first paint.
  experimental: { inlineCss: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
