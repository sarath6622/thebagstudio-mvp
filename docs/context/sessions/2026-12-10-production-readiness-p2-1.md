# 2026-12-10 · P2.1 Revocable, database-backed sessions (v0.9.0)

## Asked
- Commit + push P1.5 (`0a95d63`), start P2.1.

## Changed (D-059)
- Migration `20261211000000_sessions`: `Session` (tokenHash unique, userId cascade, lastSeenAt, expiresAt, revokedAt, ip, userAgent).
- `src/lib/session.ts`: JWT code removed; cookie name constants only. `jose` uninstalled.
- `src/lib/auth.ts`: DB-backed `loadSession` (cached per request, sliding expiry), `startSession`, `endSession`, `revokeSessions`, `pruneSessions`; `requireAdmin` now handles "not logged in" and "not admin" itself.
- `src/middleware.ts`: only checks the cookie exists (role check moved to `requireAdmin`).
- `src/actions/auth.ts`: revoke sessions on promotion to ADMIN; `logoutEverywhere`.
- `src/app/account/page.tsx`: "Signed-in devices" (browser + OS from user agent, last active, "This device") and "Log out of all devices".
- `/api/cron/expire-orders` also prunes old sessions.
- Release 0.9.0 (everyone logs in again), D-059, architecture, plan tick, CLAUDE.md.

## Verified
- tsc, lint, 176 unit tests.
- Playwright 390×844: admin login creates a row and an httpOnly `tbs_sid` cookie; /admin opens. Deleting the row in the DB → /account and /admin go to login on the next request.
- Two browsers (Mac + Android user agents) on one customer: both listed with "This device" on the right one; "Log out of all devices" → both sent to login, both rows revoked.
- Test customer removed.

## Notes
- Demo OTP limits are per phone (30 s resend, a few per window): Playwright runs that log in repeatedly hit "Too many OTP requests"; use another number.
- After this deploys to QA, every QA login (admin too) ends once.
- `AUTH_SECRET` is still needed (test gateway signing).

## Next
- P2.2 admin login hardening (DB-managed admins, TOTP, shorter admin sessions).
