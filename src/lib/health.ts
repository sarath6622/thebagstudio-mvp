import { log } from "./log";

/**
 * Health check behind /api/health (plan P3.5, D-077). An outside uptime monitor calls it every few minutes and
 * alerts the owner when it stops answering 200. It checks the one thing every page needs: the database answers
 * `SELECT 1` within a few seconds.
 *
 * Public and unauthenticated (monitors can't log in), so the answer says only "ok" or "down": no error text,
 * hostnames, versions or settings. One result is shared for a few seconds and concurrent calls share one query,
 * so a flood of requests costs at most one query per server instance every CACHE_MS (cheaper than a rate limit,
 * which would itself write to the database on every call).
 */

export type HealthState = "ok" | "down";
export type Health = { status: HealthState; checks: { database: HealthState }; ms: number };
type Probe = () => Promise<unknown>;

export const TIMEOUT_MS = 5_000;
export const CACHE_MS = 5_000;

/** Runs the probe with a time limit. Never throws: a failure or a timeout is "down". */
export async function runHealthCheck(probe: Probe, timeoutMs = TIMEOUT_MS): Promise<Health> {
  const start = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      probe(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer within ${timeoutMs} ms`)), timeoutMs);
      }),
    ]);
    return { status: "ok", checks: { database: "ok" }, ms: Date.now() - start };
  } catch (e) {
    const ms = Date.now() - start;
    log.error("health", "database check failed", { ms }, e);
    return { status: "down", checks: { database: "down" }, ms };
  } finally {
    clearTimeout(timer);
  }
}

/** A health check that reuses its last result for `cacheMs` and lets concurrent callers share one probe. */
export function cachedHealthCheck(probe: Probe, { cacheMs = CACHE_MS, timeoutMs = TIMEOUT_MS, now = Date.now } = {}) {
  let last: { at: number; result: Health } | undefined;
  let running: Promise<Health> | undefined;
  return function check(): Promise<Health> {
    if (last && now() - last.at < cacheMs) return Promise.resolve(last.result);
    running ??= runHealthCheck(probe, timeoutMs).then((result) => {
      last = { at: now(), result };
      running = undefined;
      return result;
    });
    return running;
  };
}
