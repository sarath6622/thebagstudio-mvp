import * as Sentry from "@sentry/nextjs";
import { redact, scrubText } from "./redact";

/**
 * Structured server logs (D-071, plan P3.1). One line per entry:
 * - production: JSON `{"level","scope","msg",…fields}` so Vercel's log search can filter by field
 *   (e.g. `"orderNumber":"TBS-1042"`, `"alert":"payment_mismatch"`);
 * - development: `[scope] msg {fields}`, easy to read in the terminal.
 * Fields go through lib/redact.ts first: login codes, tokens, secrets, addresses and emails are removed and
 * phones masked, whatever the caller passes. Keep `msg` constant and put ids in fields, so Sentry groups one
 * kind of problem into one issue.
 *
 * `log.error` is also sent to Sentry (when NEXT_PUBLIC_SENTRY_DSN is set), so problems we catch and handle
 * still show up there. Owner-facing alerts go through lib/alerts.ts, which builds on this.
 * Payment paths pass `requestId` (Vercel's x-vercel-id, see requestIdFrom) and `orderNumber`/`orderId`.
 */

export type LogFields = Record<string, unknown>;
type Level = "info" | "warn" | "error";

const json = () => process.env.NODE_ENV === "production" || process.env.LOG_FORMAT === "json";

function errorInfo(err: unknown) {
  if (err instanceof Error) return { name: err.name, message: scrubText(err.message), stack: err.stack?.split("\n").slice(0, 6).join("\n") };
  return err === undefined ? undefined : { message: scrubText(String(err)) };
}

function write(level: Level, scope: string, msg: string, fields: LogFields = {}, err?: unknown) {
  const clean = redact(fields);
  const e = errorInfo(err);
  const line = json()
    ? JSON.stringify({ level, scope, msg: scrubText(msg), ...clean, ...(e ? { err: e } : {}), time: new Date().toISOString() })
    : `[${scope}] ${scrubText(msg)}${Object.keys(clean).length ? " " + JSON.stringify(clean) : ""}${e ? ` — ${e.message}` : ""}`;
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
  return clean;
}

/** Sends an error to Sentry, grouped by scope + message (or by `alert` kind). A no-op without a DSN. */
function report(scope: string, msg: string, clean: LogFields, err?: unknown) {
  try {
    const alert = typeof clean.alert === "string" ? clean.alert : undefined;
    const tags: Record<string, string> = { scope };
    if (alert) tags.alert = alert;
    if (typeof clean.requestId === "string") tags.request_id = clean.requestId;
    if (typeof clean.orderNumber === "string") tags.order = clean.orderNumber;
    const context = { tags, extra: { ...clean, msg }, fingerprint: alert ? ["alert", alert] : [scope, msg] };
    if (err instanceof Error) Sentry.captureException(err, context);
    else Sentry.captureMessage(`[${scope}] ${scrubText(msg)}`, { ...context, level: "error" });
  } catch {
    // reporting must never break the request
  }
}

export const log = {
  info: (scope: string, msg: string, fields?: LogFields) => void write("info", scope, msg, fields),
  warn: (scope: string, msg: string, fields?: LogFields) => void write("warn", scope, msg, fields),
  /** Logs and reports to Sentry. Pass the caught error as `err` to keep its stack trace. */
  error: (scope: string, msg: string, fields?: LogFields, err?: unknown) => report(scope, msg, write("error", scope, msg, fields, err), err),
};

/** Vercel's id for this request (also in Vercel's own log view and the response's x-vercel-id header). */
export function requestIdFrom(headers: Headers | { get(name: string): string | null }): string | undefined {
  return headers.get("x-request-id") ?? headers.get("x-vercel-id") ?? undefined;
}
