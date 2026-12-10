# 2026-12-10 · P2.3 Admin audit log (v0.11.0)

## Asked
- Commit + push P2.2 (`409c20c`, QA deployed v0.10.0), start P2.3.

## Changed (D-061)
- Migration `20261211020000_audit_log`: `AuditLog` (actor copied, no FK; action, entity, entityId, summary, before/after JSON, ip, userAgent).
- `lib/audit.ts` (`audit()`, `AUDIT_AREAS`), `lib/audit-diff.ts` (+ tests).
- `audit()` calls in every mutating function of `actions/admin.ts` (products incl. stock/flags/bulk, categories, order status/shipping/note, reviews incl. bulk, refunds, payment check, resolve issue), `actions/admin-auth.ts` (2FA setup, sign-in, wrong codes, backup codes, admin add/role/remove/reset), CSV export routes, owner bootstrap in `actions/auth.ts`.
- `/admin/activity` (owner only) + sidebar "Activity log" (owner only; `AdminSidebar` now gets `role`).
- Release 0.11.0, D-061, architecture, plan, CLAUDE.md.

## Verified
- tsc, lint, 189 unit tests.
- Playwright (1280): set up 2FA (wrong code first), stock 22→23→22, hide/show a review, customer CSV export, price edit and revert. Activity log shows each with readable lines (price ₹2,499 → ₹2,498 only, no unchanged fields), Export and Wrong code tags; filters Needs attention / area / search work.
- Local: owner's authenticator reset again (set up your own phone on next admin visit). Log rows from the test kept.

## Next
- P2.4 OTP abuse protection (per-IP + global limits, CAPTCHA).
