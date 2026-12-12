import * as Sentry from "@sentry/nextjs";
import { beforeBreadcrumb, scrubEvent, sentryDataCollection, sentryDsn, sentryEnvironment } from "./lib/sentry-scrub";

/** Sentry in the edge runtime (middleware) (D-071). Off without NEXT_PUBLIC_SENTRY_DSN. */
const dsn = sentryDsn();
if (dsn) {
  Sentry.init({
    dsn,
    environment: sentryEnvironment(),
    dataCollection: sentryDataCollection,
    beforeSend: scrubEvent,
    beforeBreadcrumb,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
  });
}
