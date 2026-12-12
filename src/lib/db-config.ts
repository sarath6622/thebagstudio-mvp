import type { PoolConfig } from "pg";

/**
 * Turns DATABASE_URL into node-postgres pool settings (plan P4.2, D-079). Pure, so it's unit-tested.
 *
 * The URL may still carry Prisma-engine parameters from before the switch to the pg driver adapter:
 * - `connection_limit` → the pool size (`prisma dev` locally takes one connection at a time, so its URLs say 1);
 * - `connect_timeout` (seconds) → how long to wait for a connection, e.g. while Neon wakes a suspended compute;
 * - `pgbouncer`, `pool_timeout`, `socket_timeout`, `max_idle_connection_lifetime`, `statement_cache_size`, `schema` → meaningless to pg, removed.
 * `sslmode=require` is pg's current behaviour spelled out (verify-full: Neon's certificates are public ones), so
 * pg doesn't print its deprecation warning; `channel_binding=require` (Neon's default URL) turns on SCRAM-PLUS.
 */

/** Neon's pooler (PgBouncer) takes up to 10,000 clients, so a few per server instance is cheap. Vercel advises against 1. */
export const DEFAULT_POOL_MAX = 10;
/** Close idle connections quickly: Vercel keeps an instance alive until they're gone (attachDatabasePool). */
export const IDLE_TIMEOUT_MS = 5_000;
/** Long enough for Neon to wake a compute that suspended after 5 idle minutes (usually well under a second). */
export const CONNECT_TIMEOUT_MS = 15_000;

const PRISMA_ONLY = ["connection_limit", "connect_timeout", "pgbouncer", "pool_timeout", "socket_timeout", "max_idle_connection_lifetime", "statement_cache_size", "schema"];

export function poolConfig(databaseUrl: string): PoolConfig {
  // No URL (a build step that never queries): don't throw at import; a query would fail clearly instead.
  if (!databaseUrl) return { max: DEFAULT_POOL_MAX, idleTimeoutMillis: IDLE_TIMEOUT_MS, connectionTimeoutMillis: CONNECT_TIMEOUT_MS };
  const url = new URL(databaseUrl);
  const p = url.searchParams;

  const limit = Number(p.get("connection_limit"));
  const connectS = Number(p.get("connect_timeout"));
  const channelBinding = p.get("channel_binding");
  for (const k of [...PRISMA_ONLY, "channel_binding"]) p.delete(k);

  const sslmode = p.get("sslmode");
  if (sslmode === "require" || sslmode === "prefer" || sslmode === "verify-ca") p.set("sslmode", "verify-full");

  return {
    connectionString: url.toString(),
    max: Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_POOL_MAX,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: connectS > 0 ? connectS * 1000 : CONNECT_TIMEOUT_MS,
    ...(channelBinding === "require" ? { enableChannelBinding: true } : {}),
  } as PoolConfig;
}
