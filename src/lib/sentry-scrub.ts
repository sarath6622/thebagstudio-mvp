import type * as Sentry from "@sentry/nextjs";
import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

type DataCollection = NonNullable<NonNullable<Parameters<typeof Sentry.init>[0]>["dataCollection"]>;
import { redact, scrubText } from "./redact";

/**
 * Shared Sentry setup for the server, edge and browser configs (D-071, plan P3.1).
 * Sentry is off unless NEXT_PUBLIC_SENTRY_DSN is set (one public value, read by all three runtimes).
 * Nothing personal leaves the store: no cookies, no request bodies, only a few harmless headers, no user
 * details beyond the internal id, and every text (messages, URLs, breadcrumbs, extra data) goes through
 * lib/redact.ts, so phones are masked and emails removed.
 */

export const SENTRY_TUNNEL = "/monitoring"; // browser events come back through our own domain (CSP 'self', no ad-blockers)

export const sentryDsn = () => process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

/** "qa", "production", "preview" or "development": lets one Sentry project hold QA and the real store apart. */
export const sentryEnvironment = () =>
  process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV || "development";

const KEEP_HEADERS = new Set(["user-agent", "referer", "content-type", "x-vercel-id", "x-request-id"]);

export const sentryDataCollection: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: [...KEEP_HEADERS] }, response: false },
  httpBodies: [],
  urlQueryParams: true, // scrubbed below
};

function scrubBreadcrumb(b: Breadcrumb): Breadcrumb {
  return { ...b, message: b.message ? scrubText(b.message) : b.message, data: b.data ? redact(b.data) : b.data };
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.message) event.message = scrubText(event.message);
  if (event.logentry?.message) event.logentry.message = scrubText(event.logentry.message);
  for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubText(ex.value);
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  if (event.request) {
    const r = event.request;
    delete r.cookies;
    delete r.data;
    if (r.url) r.url = scrubText(r.url);
    if (typeof r.query_string === "string") r.query_string = scrubText(r.query_string);
    else if (r.query_string) r.query_string = redact(r.query_string);
    if (r.headers) r.headers = Object.fromEntries(Object.entries(r.headers).filter(([k]) => KEEP_HEADERS.has(k.toLowerCase())));
  }
  if (event.extra) event.extra = redact(event.extra);
  if (event.contexts) event.contexts = redact(event.contexts);
  if (event.tags) event.tags = redact(event.tags);
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  return event;
}

export const beforeBreadcrumb = (b: Breadcrumb) => scrubBreadcrumb(b);
