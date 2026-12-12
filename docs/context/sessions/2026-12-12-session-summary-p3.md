# 2026-12-12 · Summary: P3.1 (monitoring) and P3.2 (tests) done; next P3.2b Next.js 16 upgrade

Handoff for a fresh session. One working session covered P3.1 and P3.2 of `docs/context/production-readiness-plan.md`;
each has its own log (`2026-12-12-production-readiness-p3-1.md`, `…-p3-2.md`). **Start P3.2b (upgrade to Next.js 16) next.**

## Asked
- Continue the plan: P3.1, then P3.2, each one item at a time: implement → test → docs + release notes → "commit and
  push? next is X" → on "yes" commit, push `main` (deploys QA), confirm QA serves the version.
- During P3.2 the user asked which Next.js version we run and how long it's supported, then chose: work around the
  "Saving…" bug now, finish P3.2, and add the Next 16 upgrade to the plan.
- End: save memory so a new conversation can start the next item.

## Decisions taken with the user
- **D-071** Sentry (`@sentry/nextjs` v11) for errors only, off until `NEXT_PUBLIC_SENTRY_DSN`; PII scrubbed; browser SDK
  lazy-loaded (+3 kB instead of +71 kB first load); `/monitoring` tunnel (CSP unchanged). JSON logs (`lib/log.ts`).
  Owner alerts (`lib/alerts.ts`) → log + Sentry issue tagged `alert` + optional `ALERT_WEBHOOK_URL` (Telegram/Slack/
  Discord/Google Chat), max one per kind per 30 min. 5xx spikes = a Sentry alert rule. No email/WhatsApp from the app.
- **D-072** Workaround for admin forms hanging on "Saving…" on production builds: no `loading.tsx` at the app root
  (home's moved to `src/app/(home)/`); admin, checkout, pay, login have no loading boundary. Chosen over "upgrade now"
  and "just document"; to be undone after Next 16.
- **D-073** Three test layers: unit (`npm test`), integration on a real Postgres (`npm run test:db`), Playwright E2E
  (`npm run test:e2e`, `E2E_SERVER=prod` for a production build). Each uses its own throwaway `prisma dev` database.
- **Plan item P3.2b added** before P3.3 and as a launch blocker: upgrade to Next.js 16 (Next 15 security releases end
  **2027-01-31** per nextjs.org/support-policy; Next 16.3+ also fixes the hang at its root).

## Done (pushed to `main`, QA deployed)
| Version | Commit | Item |
|---|---|---|
| 0.17.0 | bf4b12e | P3.1 Sentry, structured logs, owner alerts, error pages (`app/error.tsx`, `app/global-error.tsx`) |
| 0.18.0 | 5f97d44 | P3.2 tests (243 unit, 19 integration, 9 E2E) + "Saving…" hang workaround |

Key files: `src/lib/{log,redact,alerts,sentry-scrub,sentry-client,report-client-error}.ts`, `src/sentry.{server,edge}.config.ts`,
`src/instrumentation(.ts|-client.ts)`, `next.config.ts` (`withSentryConfig`, `NEXT_DIST_DIR`), `scripts/test-{db,e2e}.mjs`,
`vitest.db.config.ts`, `src/test/{db-setup,fixtures}.ts`, `src/lib/*.db.test.ts`, `playwright.config.ts`, `e2e/*`,
`docs/context/monitoring-setup.md`. Architecture: "Monitoring" and "Tests" sections.

## Bugs found / gotchas (read these)
- **Production-only hang:** admin Save & ship / Save note saved, but the button stayed on "Saving…". Response complete
  in ~110 ms, no console errors; already present before v0.17.0. Upstream React/Next bug (facebook/react#35399,
  vercel/next.js#86055), fixed in Next 16.3.0, no 15.5.x backport; set off by a `loading.tsx` above the page. Fixed by
  D-072. Still exposed until Next 16: store pages with skeletons and stay-on-page actions (cart quantity, account name,
  reviews), intermittently.
- **Always run `E2E_SERVER=prod npm run test:e2e`** before releasing auth/form/navigation changes: `next dev` hides
  production-only router behaviour (D-068, D-072).
- `prisma dev` (PGlite): one connection at a time and no prepared statements: the app client needs
  `connection_limit=1&pgbouncer=true`, migrations the plain URL (the scripts handle it). If it starts failing with
  "prepared statement already exists", `npx prisma dev stop tbs-test` (or `tbs-e2e`) and rerun.
- Logging in the same number twice within 30 s is refused (resend cooldown), and there's an hourly per-number limit;
  6 digits auto-submit the code field. Specs reuse a saved session. Clear `OtpCode`/`RateLimit` in the E2E DB if a
  manual probe gets locked out.
- A not-found page under a streaming route answers 200; assert the page text, not the status.
- Building with `NEXT_DIST_DIR=.next-e2e` makes Next add `.next-e2e/types` to `tsconfig.json` (already added in the
  compact form) and leaves stale route types; delete `.next-e2e` / `.next/types` if tsc complains about a moved page.
- Next.js prints thrown errors to the server log itself, unscrubbed; Sentry's copy is scrubbed.
- The Playwright MCP browser was locked by another session; the E2E suite uses its own Chromium
  (`npx playwright install chromium`, already installed).

## Open items
**Waiting on the user**
- Monitoring settings in Vercel (QA): `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT=qa`, optional
  `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT`, the two Sentry alert rules, optional Telegram `ALERT_WEBHOOK_URL`;
  redeploy. Steps: `docs/context/monitoring-setup.md`.
- Check on QA that admin Save & ship / Save note now show "Saved." (needs the owner's authenticator).
- From P2 (still open): CSP enforce after clean logs (`CSP_ENFORCE=true`), Turnstile keys, optional Blob token rotation.
- Real production is being set up separately from the week of 2026-12-14; QA = thebagstudio-mvp.vercel.app.

**Next work: P3.2b Upgrade to Next.js 16** (full brief in the plan's P3.2b section)
- Today: `next@15.5.29` (last 15.x), `react@19.1.0`; latest is 16.5.1. `npx @next/codemod@latest upgrade`, then check:
  middleware → `proxy.ts` (CSP nonce + login redirect), async request APIs, `next.config.ts`, Turbopack as default
  (Sentry options, `NEXT_DIST_DIR`), `instrumentation-client.ts`, caching defaults, `@sentry/nextjs` support.
- Verify: `npm test`, `npm run test:db`, `npm run test:e2e` and `E2E_SERVER=prod npm run test:e2e`; hand-test admin
  (2FA, refunds, reports) and a Razorpay test payment; bundle size; no CSP violations. Then undo D-072 if wanted.
- After that: P3.3 CI (run `test:db` with a Postgres service container for real race concurrency, E2E prod, migration
  replay-and-diff, `npm audit`: 13 pre-existing advisories), P3.4 staging, P3.5 health check.
- Local leftovers: `prisma dev` instances `tbs-test`, `tbs-e2e` (kept for test runs).
