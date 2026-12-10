# 2026-12-10 · P2.2 Admin login hardening (v0.10.0)

## Asked
- Commit + push P2.1 (`0dfab66`, QA deployed v0.9.0), start P2.2.

## Changed (D-060)
- Migration `20261211010000_admin_2fa`: User `totpSecret/totpEnabledAt/totpLastStep/totpFailures/totpLockedUntil`, `BackupCode`, Session `mfaAt/adminSeenAt/stepUpAt`; oldest ADMIN → OWNER.
- New: `lib/totp.ts` (+ tests), `lib/secret-box.ts` (+ tests), `lib/admin-2fa.ts`, `lib/roles.ts`, `actions/admin-auth.ts`, `/login/2fa` (enrol / verify), `components/admin/TwoStep.tsx`, `components/admin/StepUp.tsx` (dialog, `withStepUp`, `ExportLink`), `/admin/team` + `components/admin/Team.tsx`, sidebar "Admins & security", `prisma/admin-code.ts` (`npm run admin:code`). Dependency: `qrcode`.
- `lib/auth.ts`: `adminGate`, `requireAdmin` (12 h / 1 h, returns to `x-tbs-path`), `requireOwner`, `markSecondFactor`, `hasRecentStepUp`. Middleware passes the admin path.
- `actions/auth.ts`: ADMIN_PHONES only bootstraps the first owner; demo PIN / hidden codes by DB role.
- Step-up on refunds, cancel with captured online payment, deletes (single + bulk), CSV exports, admin management.
- Every admin page calls `requireAdmin()` itself (layout isn't re-run on client navigation).
- Fix: refund form errors were invisible (form closed on submit).
- Seed: only creates the first owner, never changes roles.
- Release 0.10.0, D-060, architecture, plan, CLAUDE.md, .env.example.

## Verified
- tsc, lint, 185 unit tests (RFC 6238/4226 vectors, replay, encryption tamper/key change).
- Playwright: owner login → setup page (QR + key) → wrong code "4 tries left" → right code → backup codes (copy/download, must tick "saved") → admin. Admins & security page (1280). Add admin with stale step-up → "Confirm it's you" dialog → code → added. Idle 61 min → `/login/2fa?next=/admin/orders?status=PAID` → backup code → "9 left" → back to the same page. 12 h max → reused code refused → fresh code → admin. Export: direct URL 403; button → dialog; 5 wrong → locked 15 min; valid code → CSV downloaded; second export within 5 min no prompt. New admin's first visit → setup page; direct admin URLs refused. Owner removes them → their next request lands on /login. Refund and cancel with stale step-up → dialog; Cancel → "Not done…" message, order unchanged.
- Local cleanup: test admin removed; owner's authenticator reset and sessions revoked (set up your own phone on next admin visit).

## Notes
- QA after deploy: 9999999999 becomes OWNER (migration) and must set up an authenticator on first admin visit. The client demo needs whoever presents to have the app, or add the client as an admin with their own number.
- Hydration warning on `/admin/team` inputs (`style={{}}` added outside our code, likely the automation browser); not from this change.
- Not done: IP allowlist (optional).

## Next
- P2.3 admin audit log.
