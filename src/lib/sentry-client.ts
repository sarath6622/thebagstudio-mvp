import * as Sentry from "@sentry/nextjs";
import { beforeBreadcrumb, scrubEvent, sentryDataCollection, sentryEnvironment, SENTRY_TUNNEL } from "./sentry-scrub";

/**
 * The browser half of Sentry (D-071), loaded lazily by src/instrumentation-client.ts so the SDK isn't in any
 * page's first download. Errors only: no session replay (it would record what customers type), no tracing.
 * Events go to /monitoring on our own domain, which the server forwards to Sentry.
 */
export function initSentryClient(dsn: string) {
  if (Sentry.isInitialized()) return Sentry; // the idle loader and an error page can both get here
  Sentry.init({
    dsn,
    environment: sentryEnvironment(),
    tunnel: { path: SENTRY_TUNNEL },
    dataCollection: sentryDataCollection,
    beforeSend: scrubEvent,
    beforeBreadcrumb,
    tracesSampleRate: 0,
    // Noise from browser extensions, in-app browsers and old phones, not our code.
    ignoreErrors: ["ResizeObserver loop", "Non-Error promise rejection captured", /^Script error\.?$/],
    denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-(web-)?extension:\/\//],
  });
  return Sentry;
}
