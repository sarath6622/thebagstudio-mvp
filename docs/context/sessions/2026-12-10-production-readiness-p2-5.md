# 2026-12-10 · P2.5 Kill demo mode in production (v0.13.0)

## Asked
- Commit + push P2.4 (`511cfcf`, QA deployed v0.12.0), start P2.5.

## Changed (D-063)
- `lib/env.ts` (`checkEnv`, `assertEnv`, `isLaunched`) + tests; `src/instrumentation.ts` runs it at server start.
- Runtime guards when `LAUNCHED=true`: `otpDevMode()` false, PIN ignored (`otp.ts`), dummy gateway refused (`payments.ts`), console SMS refused (`sms.ts`).
- "Ready for real customers?" checklist (owners) on `/admin/team`.
- Release 0.13.0, D-063, architecture, plan, CLAUDE.md, .env.example (`LAUNCHED`).

## Verified
- tsc, lint, 196 unit tests (incl. env checks).
- `LAUNCHED=true next dev` with local settings → "An error occurred while loading instrumentation hook: [env] LAUNCHED=true, so the store won't start…" and no page served. Normal start works; the checklist lists 5 local items.
- QA's env pulled for a dry run: Vercel returns sensitive values as "[SENSITIVE]", so it couldn't be verified; the always-fatal list was narrowed to settings that already break the store, so QA can't be taken down by this. Check QA responds after deploy.
- Local: owner's authenticator reset again; rate-limit rows cleared.

## Next
- P2.6 audit every entry point (zod input + own auth check).
