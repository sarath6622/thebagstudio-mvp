import * as Sentry from "@sentry/nextjs";
import { beforeBreadcrumb, scrubEvent, sentryDataCollection, sentryDsn, sentryEnvironment, SENTRY_TUNNEL } from "./lib/sentry-scrub";

/** Sentry on the Node.js server (D-071). Off without NEXT_PUBLIC_SENTRY_DSN. Loaded by src/instrumentation.ts. */
const dsn = sentryDsn();
if (dsn) {
  Sentry.init({
    dsn,
    environment: sentryEnvironment(),
    dataCollection: sentryDataCollection,
    beforeSend: scrubEvent,
    beforeBreadcrumb,
    // Errors only; no performance tracing (keeps within Sentry's free quota). Raise with SENTRY_TRACES_SAMPLE_RATE.
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
    // Answers the browser's events at /monitoring and forwards them to Sentry (CSP stays 'self').
    integrations: [Sentry.serveTunnelIntegration({ path: SENTRY_TUNNEL })],
  });
}
