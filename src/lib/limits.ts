import "server-only";
import { headers } from "next/headers";
import { clientIp } from "./client-ip";
import { limitPer, waitText, type LimitResult } from "./rate-limit";

/**
 * Rate limits for the store's other costly or abusable entry points (D-069, plan P2.9). Login codes have their
 * own (lib/otp-limits.ts, D-062). Counters live in Postgres (lib/rate-limit.ts). The numbers are set well above
 * what a real customer or admin does, so only scripts and abuse hit them.
 */
export const LIMITS = {
  /** Each unpaid order holds stock for 15 minutes: stops one account tying up the shelves. */
  order: { name: "order:user", limit: 10, windowSec: 3600 },
  review: { name: "review:user", limit: 20, windowSec: 86_400 },
  /** Photos cost storage and moderation (D-067). */
  reviewPhotos: { name: "review-photos:user", limit: 5, windowSec: 86_400 },
  /** Only lookups missing the CDN/data cache reach us; each may call India Post. */
  pincode: { name: "pincode:ip", limit: 30, windowSec: 600 },
  /** Searches scan the catalog with ILIKE; generous for people, tight for scrapers. */
  search: { name: "search:ip", limit: 60, windowSec: 60 },
  /** Product views and recent searches (D-084): one write/read per product page or search-box focus. */
  views: { name: "views:ip", limit: 120, windowSec: 600 },
  history: { name: "history:ip", limit: 120, windowSec: 600 },
  /** CSV exports carry every customer's phone and address. */
  export: { name: "export:admin", limit: 20, windowSec: 3600 },
  /** A customer's own data download (P5.1): a few a day is plenty. */
  myData: { name: "my-data:user", limit: 5, windowSec: 86_400 },
} as const;

export type LimitName = keyof typeof LIMITS;

export function hitLimit(which: LimitName, subject: string): Promise<LimitResult> {
  const l = LIMITS[which];
  return limitPer(l.name, subject, l.limit, l.windowSec);
}

/** The caller's IP for per-connection limits ("unknown" locally, where there's no proxy header). */
export async function requestIp(h?: Headers): Promise<string> {
  return clientIp(h ?? (await headers())) ?? "unknown";
}

export const tryAgainIn = (r: LimitResult) => `Try again in ${waitText(r.retryAfterSec)}.`;
