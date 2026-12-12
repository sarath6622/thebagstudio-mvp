import * as Sentry from "@sentry/nextjs";

/**
 * Runs once when a server instance starts (Next.js).
 * - Settings check: see src/lib/env.ts (D-063).
 * - Sentry error tracking (D-071); off without NEXT_PUBLIC_SENTRY_DSN. Everything, the proxy included, runs on
 *   Node.js since Next 16, so there is no edge config.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
    const { assertEnv } = await import("./lib/env");
    assertEnv();
  }
}

/** Every unhandled error in a page, server action, route handler or proxy goes to Sentry. */
export const onRequestError = Sentry.captureRequestError;
