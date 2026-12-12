/**
 * Sentry in the browser (D-071), off without NEXT_PUBLIC_SENTRY_DSN (inlined at build time: redeploy after
 * setting it). The SDK (~60 kB) is loaded after the page is idle, not with it, so shoppers on slow phones
 * don't pay for it up front. Errors that happen before it arrives are kept and sent once it's loaded.
 * Error pages report through reportClientError (lib/report-client-error.ts).
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn && typeof window !== "undefined") {
  const early: unknown[] = [];
  const onError = (e: ErrorEvent) => early.push(e.error ?? e.message);
  const onRejection = (e: PromiseRejectionEvent) => early.push(e.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  const load = () =>
    import("./lib/sentry-client").then(({ initSentryClient }) => {
      const Sentry = initSentryClient(dsn);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      for (const err of early.splice(0)) Sentry.captureException(err);
    });

  const idle = (cb: () => void) => ("requestIdleCallback" in window ? window.requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 2000));
  if (document.readyState === "complete") idle(load);
  else window.addEventListener("load", () => idle(load), { once: true });
}
