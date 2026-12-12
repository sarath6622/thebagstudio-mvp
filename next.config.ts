import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { STATIC_SECURITY_HEADERS } from "./src/lib/csp";
import { isProduction } from "./src/lib/app-env";

const nextConfig: NextConfig = {
  // Docker (docs/context/docker.md): a self-contained server in .next/standalone. Off for Vercel and local builds.
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" as const } : {}),
  // The E2E tests run their own server next to your dev server; a separate build folder keeps them apart.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  experimental: {
    // Photo uploads go through server actions (default limit 1 MB).
    // Images are compressed in the browser first; 4 MB keeps us under Vercel's 4.5 MB cap.
    serverActions: { bodySizeLimit: "4mb" },
  },
  poweredByHeader: false,
  // Security headers on every response (D-065). The CSP is added per page by the proxy (src/proxy.ts) (it needs a nonce).
  async headers() {
    // Only the live store may appear in search results (D-076): every other copy says noindex on every response.
    const noindex = isProduction() ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [{ source: "/:path*", headers: [...STATIC_SECURITY_HEADERS, ...noindex] }];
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
});
