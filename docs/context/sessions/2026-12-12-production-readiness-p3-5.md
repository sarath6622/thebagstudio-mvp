# 2026-12-12 · Production readiness P3.5: uptime + health (v0.20.1)

## Asked
"start p3.5" (handoff: `2026-12-12-session-summary-p3-5.md`).

## Changed
- `src/lib/health.ts`: `runHealthCheck(probe, timeoutMs)` (5 s limit, never throws, failure → `log.error("health", "database check failed")`)
  and `cachedHealthCheck` (result reused 5 s per instance, concurrent calls share one query).
- `src/app/api/health/route.ts`: `GET` → 200 `{"status":"ok","checks":{"database":"ok"},"ms"}` / 503 `"down"`; `HEAD` same
  status, no body; `force-dynamic`, `Cache-Control: no-store`. No input, so nothing to parse (D-064); public by design.
- Tests: `src/lib/health.test.ts` (ok, failure hides error text, timeout, sharing/caching, recovery); E2E check in
  `e2e/access.spec.ts` (real server + DB: 200, no-store, exact body, HEAD).
- Docs: D-077; `monitoring-setup.md` §4 (Better Stack monitors: health, home keyword "The Bag Studio", one product page;
  2 failed checks before alerting; staging every 30 min, live every 3 min); architecture.md (Monitoring); plan ticked.
- Release 0.20.1 ("Find out when the shop is down").

## Checked
- Dev server on :3301 with the local DB: 200 + no-store + security headers; 50 calls in 0.3 s. Second server on :3302
  with an unreachable DATABASE_URL: 503 `down`, body without error text, one `[health]` log line.
- `npm run ci` green (10 E2E on a production build).
- Staging's Neon: computes 0.25–2 CU, suspend after the 5-min default. Free plan = 100 CU-h/project/month; a 3-min
  check keeps it awake (~180 CU-h at 0.25 CU) and Neon would suspend staging when the quota ran out → staging checks every 30 min.

## Open items (waiting on the owner)
- Create the Better Stack monitors for staging (after this deploys); check Better Stack's free-plan terms for
  commercial use (one comparison says personal use; UptimeRobot free allows commercial use and is the fallback).
- Same monitors for the live URL once the live project exists (week of 2026-12-14); budget 3-min checks against the
  live Neon plan.
- Still open from earlier: Sentry DSN + alert rules, `ALERT_WEBHOOK_URL`, `CSP_ENFORCE=true`, Turnstile keys.

## Next
P4.1 catalog caching.
