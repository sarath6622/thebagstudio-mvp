import * as Sentry from "@sentry/nextjs";

/**
 * Runs once when a server instance starts (Next.js).
 * - Settings check: see src/lib/env.ts (D-063).
 * - Sentry error tracking (D-071): server and edge configs; off without NEXT_PUBLIC_SENTRY_DSN.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
    const { assertEnv } = await import("./lib/env");
    assertEnv();
  }
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

/** Every unhandled error in a page, server action, route handler or middleware goes to Sentry. */
export const onRequestError = Sentry.captureRequestError;
