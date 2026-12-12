import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { STATIC_SECURITY_HEADERS } from "./src/lib/csp";

const nextConfig: NextConfig = {
  // The E2E tests run their own server next to your dev server; a separate build folder keeps them apart.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  experimental: {
    // Photo uploads go through server actions (default limit 1 MB).
    // Images are compressed in the browser first; 4 MB keeps us under Vercel's 4.5 MB cap.
    serverActions: { bodySizeLimit: "4mb" },
  },
  poweredByHeader: false,
  // Security headers on every response (D-065). The CSP is added per page by middleware (it needs a nonce).
  async headers() {
    return [{ source: "/:path*", headers: STATIC_SECURITY_HEADERS }];
  },
};

// Sentry (D-071): readable stack traces need the build to upload source maps, which happens only when
// SENTRY_AUTH_TOKEN (+ SENTRY_ORG, SENTRY_PROJECT) are set in Vercel. Without them the build is unchanged.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, delete: true }, // uploaded to Sentry, not served to visitors
  // Errors only: drop tracing, replay and debug code from the bundles (D-071).
  bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true, excludeReplayIframe: true, excludeReplayShadowDom: true, excludeReplayWorker: true },
  // Middleware errors still reach Sentry through onRequestError; wrapping it only made the edge bundle bigger.
  webpack: { autoInstrumentMiddleware: false },
});
