# 2026-12-10 → 2026-12-12 · Summary: production readiness P2 (auth & security) done; next P3

One long working session covered P2.1–P2.10 of `docs/context/production-readiness-plan.md`. Each item has its own
log (`2026-12-1x-production-readiness-p2-N.md`) with details and verification; this file is the handoff for
a fresh session. **Start P3.1 next.**

## Asked
- Work the plan's tracker top to bottom, one item at a time. For each: implement → test live (Playwright, 390×844;
  admin at 1280) → docs + release notes → ask "commit and push? next is X". On "yes": commit, push (deploys QA),
  confirm QA serves the new version, start the next item.
- Mid-session the user reported two QA errors (admin dashboard crash; admin sign-in crash). Both fixed (below).
- End of session: commit, push, save memory so a new conversation can pick up P3.

## Decisions taken with the user
D-059 … D-070 in `docs/context/decisions.md`. In short:
- D-059 sessions in Postgres (revocable), not JWT. D-060 admin TOTP (in-house, per session, 12 h / 1 h idle), roles
  OWNER/ADMIN in DB, step-up code for risky actions. D-061 audit log written by each action (`audit()`).
- D-062 OTP abuse limits in **Postgres, not Upstash** (plan deviation; one file to swap), Turnstile optional by env.
- D-063 launch lock (`LAUNCHED=true` refuses demo settings at boot; owner checklist on `/admin/team`).
- D-064 every action/route checks caller, ownership, input (`parseArgs`); middleware is never the guard.
- D-065 security headers + nonce CSP (`strict-dynamic`), **report-only until `CSP_ENFORCE=true`**.
- D-066 repair migration for the empty v0.8.2 refund migration. D-067 uploads re-encoded by sharp (no EXIF/GPS).
- D-068 leaving `/login/2fa` is a full page load. D-069 limits on orders (max 3 unpaid holds), reviews, PIN, search,
  exports. D-070 India time everywhere, guarded by a test.

## Done (versions, all pushed to `main`, QA deployed)
| Version | Commit | Item |
|---|---|---|
| 0.9.0 | 0dfab66 | P2.1 DB sessions, signed-in devices, log out everywhere |
| 0.10.0 | 409c20c | P2.2 admin two-step login, `/admin/team`, step-up |
| 0.11.0 | 8afd819 | P2.3 activity log `/admin/activity` |
| 0.12.0 | 511cfcf | P2.4 OTP limits, daily cap, Turnstile |
| 0.13.0 | cd55f80 | P2.5 launch lock (`lib/env.ts`, `src/instrumentation.ts`) |
| 0.13.1 | 1784b27 | P2.6 entry-point audit (`lib/validate.ts`), `setProductFlag` mass-assignment fix |
| 0.14.0 | 7c813e9 | P2.7 headers + CSP (`lib/csp.ts`, middleware on every page, `/api/csp-report`); QA Refund columns repaired |
| 0.15.0 | 768f8eb | P2.8 uploads (`lib/image-process.ts`); admin sign-in loop fix |
| 0.16.0 | 5d9614e | P2.9 limits (`lib/limits.ts`) |
| 0.16.1 | 552fed9 | P2.10 India time (`lib/dates.ts`, `timezone-guard.test.ts`, Vitest on UTC) |

Unit tests: 220 (Vitest). Architecture for every new module is in `docs/context/architecture.md`.

## Bugs found / gotchas (read these)
- **Empty migration broke QA** (`/admin` "Application error", `Refund.sentAt does not exist`): `20261210220000_refund_sending`
  was generated with `migrate diff --from-url <local DB>` when local already had the columns, so the SQL was just a comment.
  Fixed by `20261211040000_refund_columns` (`ADD COLUMN IF NOT EXISTS`). **Always open a generated `migration.sql`;**
  check drift by replaying all migrations into a throwaway DB (recipe in CLAUDE.md). Prisma migrations use
  `DATABASE_URL_UNPOOLED` (schema `directUrl`): set it too when pointing Prisma elsewhere. `migrate dev` fails (shadow DB);
  make migrations with `migrate diff` + `migrate deploy`.
- **Admin sign-in loop on production builds only** (client-side exception on `/login/2fa`): a prefetched
  "/admin → /login/2fa" redirect in the client router cache was reused after the code. Fix D-068. **Test auth/redirect
  flows on a production build** (`next build && next start -p 3100` in the scratch copy), not only `next dev`.
- Production builds hide on-screen login codes for **staff** numbers even with `OTP_DEV_MODE=true` (by design; read the
  code from the `[sms:console]` server log locally).
- Vercel logs: Hobby keeps ~1 hour. `npx vercel logs --since 55m -q 'level:error' --json` (the CLI isn't installed globally).
  Vercel `env pull` returns sensitive values as "[SENSITIVE]", so QA settings can't be inspected locally.
- `next.config.ts` changes need a dev-server restart. Don't `next build` in the project folder while the user's dev server
  runs; use `/private/tmp/claude-501/s/732677902948/scratchpad/buildcheck` (rsync copy with a `node_modules` symlink).
- macOS `sed` has no `\+`: a masking command printed the local `BLOB_READ_WRITE_TOKEN` into tool output (not sent
  anywhere). Mask secrets with `cut -d= -f1` instead.
- Local uploads go to the real Blob store when `BLOB_READ_WRITE_TOKEN` is in `.env.local`; start the dev server with
  `BLOB_READ_WRITE_TOKEN= npm run dev` to keep test uploads on disk.
- After live tests: reset the owner's (9999999999) authenticator (the user sets up their own phone), delete test users
  (8547123690…), release held stock, clear `RateLimit` rows.

## Open items
**Waiting on the user**
- Confirm the QA admin sign-in works on v0.15.0+ (the loop fix). Their authenticator is already set up on QA.
- CSP: click around QA (admin, a test payment), then check the Vercel logs for `[csp]` lines; if clean, set
  `CSP_ENFORCE=true` in Vercel and redeploy.
- Create a Cloudflare Turnstile widget (hostname thebagstudio-mvp.vercel.app, Managed) and add `TURNSTILE_SITE_KEY` /
  `TURNSTILE_SECRET_KEY` in Vercel.
- Optionally rotate the Vercel Blob token (see gotcha above), then update `.env.local` and QA.
- Delete the scratch build folder `/private/tmp/claude-501/s/732677902948/scratchpad/buildcheck` when no longer needed.
- Client demo: whoever presents needs the owner's authenticator, or the owner adds them as an admin on `/admin/team`.
- Real production is being set up separately (from the week of 2026-12-14); QA = thebagstudio-mvp.vercel.app.

**Next work: P3 (ops)** — see the plan's P3 section.
- **P3.1** Sentry (`@sentry/nextjs`, server + client, PII scrubbing of phones/addresses), structured JSON logs with request
  and order ids, alerts to the owner (webhook signature failures, amount mismatch, reconciliation issues, OTP cap hit,
  5xx spikes). Needs the user to create a Sentry account/project and give the DSN. Remember: add Sentry's ingest host to
  `connect-src` in `lib/csp.ts`; CSP reports could go to Sentry too.
- P3.2 tests (unit tests partly exist now: 220; add E2E checkout), P3.3 CI (include the migrations replay-and-diff check
  from D-066 and `npm test`), P3.4 staging, P3.5 health check.
