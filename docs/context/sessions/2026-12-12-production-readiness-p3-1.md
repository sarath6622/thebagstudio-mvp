# 2026-12-12 · P3.1 Error tracking + structured logs + alerts (v0.17.0)

## Asked
- Continue the readiness plan with P3.1.

## Found
- 22 `console.*` calls, free text, some with personal data: the console SMS provider printed the phone and login
  code on QA (demo mode), the OTP limiter printed IPs, webhook/payment failures went only to a log kept ~1 hour.
- No `error.tsx` / `global-error.tsx`: a crash showed Next's bare "Application error".

## Changed (D-071)
- `@sentry/nextjs` 11.27: `src/sentry.server.config.ts`, `src/sentry.edge.config.ts`, `src/instrumentation.ts`
  (loads them + `onRequestError`), `src/instrumentation-client.ts` (lazy loader) → `lib/sentry-client.ts`,
  `lib/report-client-error.ts`, `lib/sentry-scrub.ts` (shared options + `scrubEvent`), `next.config.ts` wrapped with
  `withSentryConfig` (source maps only with `SENTRY_AUTH_TOKEN`, deleted after upload; tracing/replay/debug tree-shaken;
  middleware not wrapped). Tunnel `/monitoring`, excluded from the middleware matcher.
- `lib/redact.ts` (`scrubText`, `redact`, `maskPhoneForLog`), `lib/log.ts` (`log.*`, `requestIdFrom`),
  `lib/alerts.ts` (`alert`, kinds, chat body per service, 30-min throttle via `RateLimit`).
- Alerts wired into: webhook route (bad signature / processing failure; `log.info` on success with requestId),
  `payment-webhook.ts` (money for unknown Razorpay order; other sites on the same account skipped), `mark-paid.ts`
  (other order's payment, amount mismatch, automatic refunds; `log.info` "order paid"), `refunds.ts` (not sent,
  refused at send, failed later), `reconcile.ts` (new problems or run failed), `otp-limits.ts` (daily cap),
  `actions/auth.ts` (SMS send failed). Return-verification failures → `log.error` with requestId.
- Remaining console calls moved to `log.*` (csp-report, uploads, order-expiry, turnstile, audit). Console SMS
  prints the code only off Vercel, phone masked.
- `app/error.tsx`, `app/global-error.tsx`.
- `lib/env.ts` launch items for missing Sentry / alerts. `.env.example` monitoring block.
- Tests: `redact.test.ts`, `sentry-scrub.test.ts`, `log.test.ts`, `alerts.test.ts`, env test (237 total).
- Docs: `docs/context/monitoring-setup.md` (Sentry account, alert rules incl. 5xx spike, Telegram bot), D-071,
  architecture "Monitoring", plan tracker, CLAUDE.md, release 0.17.0.

## Verified
- tsc, lint, 237 tests.
- Production build in the scratch copy with a **fake Sentry ingest server** (local HTTP recorder as the DSN) and
  `ALERT_WEBHOOK_URL` pointed at it; test-only error routes added to the scratch copy only (deleted after):
  - server page error, route handler error, browser render error (390×844 headless Chromium) all arrived, with
    0 raw phone/email matches (`+91******3210`, `[email]`), environment tag correct;
  - browser events went through `/monitoring` (200), no CSP console errors;
  - error page renders in the store look; server error page's "Reference" equals the digest in the server log;
  - two bad-signature webhooks → two error log lines, one Sentry alert issue tagged `alert=webhook_signature`,
    exactly one chat message (`{"text":"⚠️ Payment webhook refused (localtest)\n…"}`);
  - customer login still works (code on screen, name step); local log line `OTP for +91******3690: ……`.
- Bundle: shared first-load JS 102 kB before → 173 kB with Sentry loaded eagerly → **105 kB** with the lazy loader.
  Middleware 35 → 88 kB (server-side only).
- The Playwright MCP browser was locked by another session; used a Playwright script with the cached headless
  Chromium instead.
- Cleaned up: test user +918547123690 (and its OTP rows), `otp-*` / `alert:*` `RateLimit` rows, servers stopped.

## Open items
- **User:** create the Sentry project and set `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT=qa`
  (+ optional `SENTRY_AUTH_TOKEN/ORG/PROJECT`) in Vercel, add the two alert rules, optionally a Telegram bot for
  `ALERT_WEBHOOK_URL`; redeploy. Steps: `docs/context/monitoring-setup.md`.
- `npm audit` shows 13 pre-existing advisories (next/postcss, prisma config deps, vitest, @vercel/blob deps); none
  from Sentry. For P3.3.
- Not done: Next's own printed error lines are unscrubbed (can't hook); CSP reports not sent to Sentry.

## Next
- P3.2 tests (unit coverage exists for many parts; add the E2E checkout).
