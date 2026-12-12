# 2026-12-12 · Production readiness P3.5: uptime + health (v0.20.1)

## Asked
- "start p3.5" (handoff: `2026-12-12-session-summary-p3-5.md`), then "commit and push", then `/save-memory`.

## Decisions taken with the user
- **D-077** Health endpoint + outside uptime monitor. No questions were needed; choices made and reported:
  - `/api/health` is public and returns only ok/down: no error text, host, version or settings.
  - No rate limit. A `lib/limits.ts` counter writes a row on every call, which costs more than `SELECT 1`. Instead each
    server instance reuses one result for 5 s and concurrent calls share one query.
  - No `alert()` on failure. With the database down, `alert()`'s own rate-limit write fails too, and the outside
    monitor is the alerter. Failures go to `log.error` (→ Sentry).
  - Monitor: Better Stack free plan (the plan's suggestion). UptimeRobot free is the fallback: its current terms allow
    commercial use (it briefly didn't in late 2024). One comparison says Better Stack's free plan is meant for personal
    use, so the owner checks its terms at sign-up.
  - Intervals follow Neon cost: staging every 30 min, live every 3 min (see gotchas).

## Done
- **Health check:** `src/lib/health.ts`
  - `runHealthCheck(probe, timeoutMs = 5000)`: never throws; on failure logs `health` "database check failed".
  - `cachedHealthCheck(probe, { cacheMs, timeoutMs, now })`: reuses a result for 5 s; concurrent calls share one probe.
- **Route:** `src/app/api/health/route.ts`
  - Runs `db.$queryRaw\`SELECT 1\``.
  - `GET` returns 200 `{"status":"ok","checks":{"database":"ok"},"ms"}` or 503 `"down"`. `HEAD` gives the same status with
    no body.
  - `force-dynamic` and `Cache-Control: no-store`. Outside the proxy (its matcher skips `api/`). No input, so nothing to
    parse (D-064).
- **Tests:**
  - `src/lib/health.test.ts`: ok; failure hides the error text; timeout; concurrent calls share a query and results are
    cached; recovery is seen after the cache runs out.
  - `e2e/access.spec.ts`: 200, no-store, exact body, HEAD.
- **Docs:**
  - D-077 in `decisions.md`.
  - `monitoring-setup.md` §4: monitors (health, home keyword "The Bag Studio", one `/products/<slug>` page), alert after
    2 failed checks, intervals.
  - `architecture.md` (Monitoring section); plan P3.5 ticked; CLAUDE.md status.
- **Release 0.20.1** ("Find out when the shop is down"), `package.json` bumped.
- **Shipped:** commit `b29262a` pushed to `main` (pre-push CI green). Staging `/api/health` → 200 `ok`, no-store.

## Bugs found / gotchas
- **Neon compute vs check interval.** Staging's computes run 0.25–2 CU and suspend after the 5-min default.
  - Neon's free plan includes 100 CU-hours per project per month; past that it suspends the database until next month.
  - A check every 3 min keeps the database awake all month: about 180 CU-hours at 0.25 CU.
  - So staging is checked every 30 min.
  - To check the settings: `.env`'s project-scoped `NEON_API_KEY` reads the project id from Neon's refusal of
    `/projects` (same as `scripts/preview-db.mjs`), then `/projects/<id>/endpoints`.
- **Scratch dev servers.** Running `next dev` with a custom `NEXT_DIST_DIR` adds that folder to `tsconfig.json`
  `include`. Revert it and delete the folder afterwards (done).
- **Outage test.** A second dev server with `DATABASE_URL`/`DATABASE_URL_UNPOOLED` pointed at a closed port returned
  503 `down`. Env vars set on the process override `.env` files.
- `package-lock.json` still says version 0.19.0. Earlier releases didn't sync it either; left alone.

## Open items
**Waiting on the owner**
- Create the Better Stack monitors for staging: 3 monitors, every 30 min, alert after 2 failures. Check the free plan's
  terms on commercial use (fallback: UptimeRobot).
- Same monitors for the live URL once the live project exists (week of 2026-12-14). Budget 3-min checks against the live
  Neon plan.
- Still open from earlier:
  - Sentry DSN + alert rules.
  - `ALERT_WEBHOOK_URL`.
  - `CSP_ENFORCE=true` once the CSP logs are clean.
  - Turnstile keys.
  - Optional rotation of the staging Neon password.

**Next work:** P4.1 catalog caching (plan: `production-readiness-plan.md` → P4.1). P3 is complete.
