# 2026-12-12 · P3.2 Tests (v0.18.0); "Saving…" hang workaround; plan item P3.2b (Next 16)

## Asked
- Commit + push P3.1 (`bf4b12e`, v0.17.0; QA serves it). Start P3.2.
- After the E2E found the production "Saving…" hang: the user asked which Next version we run and how long it's
  supported, then chose: workaround now, finish P3.2, add the Next 16 upgrade to the plan.

## Changed
- **Unit** (Vitest, 243): `money.test.ts`, `phone.test.ts`. `vitest.config.ts` excludes `*.db.test.ts` and `e2e/`.
- **Integration** (19, D-073): `scripts/test-db.mjs` (`npm run test:db`), `vitest.db.config.ts`, `src/test/db-setup.ts`,
  `src/test/fixtures.ts`; `stock.db.test.ts`, `mark-paid.db.test.ts`, `order-expiry.db.test.ts`, `payment-webhook.db.test.ts`.
- **E2E** (9, Playwright 1.66, D-073): `scripts/test-e2e.mjs` (`npm run test:e2e`), `playwright.config.ts`,
  `e2e/constants.ts`, `e2e/setup-db.ts`, `e2e/helpers.ts`, `e2e/checkout.spec.ts` (buy → pay → other customer refused
  (order + admin) → admin ships + saves a note → customer sees tracking), `e2e/access.spec.ts` (signed-out redirects,
  CSP enforced with no blocked scripts). `next.config.ts` honours `NEXT_DIST_DIR`; `.gitignore`/ESLint ignore
  `.next-e2e`, `test-results`, `playwright-report`, `e2e/.auth`; tsconfig includes `.next-e2e/types`.
- **Bug fix (D-072):** root `src/app/loading.tsx` → `src/app/(home)/loading.tsx` with `page.tsx`; `releases/loading.tsx`.
- Plan: P3.2 ticked; **P3.2b Upgrade to Next.js 16** added before P3.3 (why, when, scope, verify) and to the launch
  blockers; P3.3 notes how CI runs the new suites. D-072, D-073, architecture "Tests", CLAUDE.md, release 0.18.0.

## Found
- On a production build, admin forms that stay on the page (Save & ship, Save note) saved but stayed on "Saving…".
  Ruled out: v0.17.0/Sentry (pre-Sentry build `f1e6843` hangs too), CSP enforce vs report-only, mobile vs desktop.
  Response complete (~110 ms, every RSC row present), no console errors. Matches facebook/react#35399 /
  vercel/next.js#86055 (fixed in Next 16.3.0, no 15.5.x backport). A build without the root `loading.tsx` fixed it.
- Next 15 support: Maintenance LTS, security releases through **31 Jan 2027** (nextjs.org/support-policy). Latest is 16.5.1.
- No data leak: another customer's order shows the not-found page (status 200 because the route streams).

## Verified
- tsc, lint, `npm test` 243, `npm run test:db` 19, `npm run test:e2e` 9/9 on `next dev` and 9/9 on `E2E_SERVER=prod`
  (twice; the second run includes the Save note check).
- Docker is installed but wasn't running; I didn't start it. The race tests run serialised on PGlite locally; real
  concurrency comes with CI (P3.3).
- Playwright MCP was locked by another session; the E2E suite uses its own Chromium (`npx playwright install chromium`).

## Open items
- **P3.2b Next 16 upgrade next** (before launch / 31 Jan 2027). Then remove the D-072 workaround if wanted.
- Still exposed until then: store pages with skeletons and stay-on-page actions (cart quantity, account name, reviews).
- Leftover local test servers: `prisma dev` instances `tbs-test` and `tbs-e2e` (stop with `npx prisma dev stop <name>`).
- From P3.1: Sentry DSN / alert settings in Vercel (docs/context/monitoring-setup.md).

## Next
- P3.2b Upgrade to Next.js 16.
