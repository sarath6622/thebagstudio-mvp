import "server-only";
import { db } from "./db";

/**
 * Rate limits (D-062, plans P2.4 / P2.9), kept in Postgres: one atomic upsert per check, fixed windows.
 * The plan suggested Upstash Redis; at this store's traffic Postgres does the job without another vendor,
 * and only this file knows where counters live, so it can move to Redis (`@upstash/ratelimit`) later.
 * Every call counts, including refused ones (hammering doesn't reset anything).
 */

export type LimitResult = { ok: boolean; count: number; limit: number; retryAfterSec: number };

/** Count one hit on `key` in a window ending at `resetAt`. */
export async function hitKey(key: string, limit: number, resetAt: Date): Promise<LimitResult> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 1);
  return { ok: count <= limit, count, limit, retryAfterSec: Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000)) };
}

/** `limit` hits per `windowSec` for one subject, e.g. limitPer("otp-send:ip", ip, 10, 3600). */
export function limitPer(name: string, subject: string, limit: number, windowSec: number) {
  const ms = windowSec * 1000;
  const n = Math.floor(Date.now() / ms);
  return hitKey(`${name}:${subject}:${n}`, limit, new Date((n + 1) * ms));
}

/** Current count without adding to it (for dashboards). */
export async function peekKey(key: string) {
  const row = await db.rateLimit.findUnique({ where: { key } });
  return row && row.resetAt.getTime() > Date.now() ? row.count : 0;
}

/** Drop finished windows (daily cron). */
export async function pruneRateLimits() {
  const res = await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  return res.count;
}

/** "2 minutes" / "an hour" for messages. */
export function waitText(sec: number) {
  if (sec < 90) return "a minute";
  const mins = Math.ceil(sec / 60);
  if (mins < 60) return `${mins} minutes`;
  const hours = Math.round(mins / 60);
  return hours <= 1 ? "an hour" : `${hours} hours`;
}
