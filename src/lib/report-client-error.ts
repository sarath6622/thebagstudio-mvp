/** Error pages report here (D-071): loads the Sentry SDK only when something actually broke. No-op without a DSN. */
export function reportClientError(error: unknown) {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  import("./sentry-client")
    .then(({ initSentryClient }) => {
      const Sentry = initSentryClient(process.env.NEXT_PUBLIC_SENTRY_DSN!);
      Sentry.captureException(error);
    })
    .catch(() => {});
}
