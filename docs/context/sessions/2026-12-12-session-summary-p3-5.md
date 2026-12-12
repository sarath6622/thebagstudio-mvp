# 2026-12-12 · Summary: P3.2b, P3.3, P3.4 done; next P3.5 uptime + health

Handoff for a fresh session. One working session covered three items of `docs/context/production-readiness-plan.md`;
each has its own log (`2026-12-12-production-readiness-p3-2b.md`, `…-p3-3.md`, `…-p3-4.md`). **Start P3.5 next.**

## Asked
- "Continue the production readiness plan with P3.2b", then P3.3, then P3.4, one item at a time, each ending with
  "commit and push? next is X". End: delete the P3.4 test branch; start P3.5 in a new conversation.

## Decisions taken with the user
- **D-074** Next.js 16.5.1 + React 19.3.1: `src/middleware.ts` → `src/proxy.ts` (Node runtime; Sentry edge config
  deleted), Turbopack builds, ESLint native flat config with the React Compiler rules (`react-hooks/set-state-in-effect`,
  `/refs`, `/immutability`) as **warnings** (31, open). First-load JS +30 kB gz (framework, accepted). The "Saving…" hang
  is fixed upstream; the D-072 layout is kept (restoring skeletons on admin/checkout/pay/login is optional).
- **D-075** CI runs **on the owner's machine**, not GitHub runners (owner worried about Actions limits; told standard
  runners are free for public repos). `npm run ci` (`scripts/ci.mjs`), enforced by `.githooks/pre-push` for pushes to
  `main`, marks commits `local-ci` on GitHub (a background job after the push). `npm run ci -- --pr <n>` for PRs.
  `.github/workflows/ci.yml` exists but is manual-only. **No branch protection** (owner merges every PR). Dependabot
  weekly/grouped + alerts + security updates (turned on in repo settings). `npm audit` 0 (vitest 4 + `overrides`).
- **D-076** **Today's QA (thebagstudio-mvp.vercel.app) is now staging**; the live store will be a **separate Vercel
  project + Neon project** deploying the `production` branch, moved only by `npm run promote` (on main + local-ci +
  staging deploy green + fast-forward; same rule in the hook). `APP_ENV` (`lib/app-env.ts`) marks copies: banner +
  noindex off production; live Razorpay keys / `LAUNCHED` refused off production. Previews: Neon branch `preview` copied
  from staging (`npm run preview-db -- setup|reset|status`, project-scoped `NEON_API_KEY` in `.env`).

## Done (all pushed to `main`, staging deployed)
| Version | Commit | Item |
|---|---|---|
| 0.19.0 | 44daa74 | P3.2b Next.js 16 upgrade |
| 0.19.1 | 933f272 (+ e369323) | P3.3 local CI, Dependabot, audit 0 |
| 0.20.0 | 0b3de5f | P3.4 staging/production split, promote, preview DB |

Release flow now: work on a branch (optional preview deployment, behind Vercel login; check it with
`npx vercel curl <url>`) → push `main` (hook runs CI ~1 min) → staging → `npm run promote` once the live project exists.

## Gotchas (read these)
- The Playwright MCP browser was locked by another session all day; hand tests used scratch Playwright scripts with the
  project's Chromium (`import { chromium } from "<repo>/node_modules/@playwright/test/index.mjs"`) at 390×844.
- Authenticator codes auto-submit at 6 digits (setup and verify). Razorpay test Netbanking: clicking a bank opens the
  bank popup at once; listen for the popup before clicking.
- Building with a custom `NEXT_DIST_DIR` makes Next edit `tsconfig.json`/`next-env.d.ts`; revert one-off changes.
- The pre-push hook refuses if non-`.md` files are uncommitted. `git push --no-verify` = emergency only.
- `next.config.ts` headers (noindex) are fixed at build time: `APP_ENV` must be set in Vercel before a deploy.
- A project-scoped Neon key can't list projects; `preview-db` reads the id from Neon's refusal (or `NEON_PROJECT_ID`).
- Docker Desktop is installed (stopped); `docker run postgres:17` gives a real Postgres for concurrency checks
  (`TEST_DATABASE_URL=… CI=true npm run test:db`).

## Open items
**Waiting on the user**
- Optional: rotate the staging Neon role password (it was printed to the local terminal once); then update Vercel
  `DATABASE_URL`/`DATABASE_URL_UNPOOLED` (Production scope) and `.env` `NEON_DATABASE_URL`.
- Live project setup (week of 2026-12-14): new Vercel project on this repo with Production Branch = `production`, own
  Neon project, `APP_ENV=production`, own `AUTH_SECRET`/`CRON_SECRET`/Blob store, Razorpay webhook to the live URL; live
  keys only at P5.5. Then `npm run promote`.
- Still open from P3.1/P2: Sentry DSN + alert rules on staging, `CSP_ENFORCE=true` after clean logs, Turnstile keys,
  checking admin Save & ship shows "Saved." on staging.

**Next work: P3.5 Uptime + health** (plan: `/api/health` checks the DB with `SELECT 1`; an external uptime monitor,
e.g. Better Stack, checks it plus the home and product pages). Things to decide/check:
- The proxy matcher already skips `api/`; keep the endpoint cheap, uncached (`dynamic = "force-dynamic"`), no secrets or
  version details beyond what's safe; consider rate limits (`lib/limits.ts`) and `log.*`/`alert()` conventions.
- Which monitor (free tier), who gets alerted (owner phone/Telegram, ties in with `ALERT_WEBHOOK_URL`), and that it
  watches staging now and the live store later (the live URL doesn't exist yet).
- New route → audited per D-064 (check caller / parse args) and covered by a unit or integration test; `npm run ci`.

**Later:** React Compiler lint warnings (D-074); Prisma 7 (would remove two `overrides`, D-075); P4 scale items.
