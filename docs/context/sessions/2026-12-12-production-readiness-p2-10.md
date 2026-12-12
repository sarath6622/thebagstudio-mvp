# 2026-12-12 · P2.10 India time everywhere (v0.16.1)

## Asked
- Commit + push P2.9 (`5d9614e`, v0.16.0), start P2.10.

## Found
- Admin pages, CSV exports and all day-boundary logic (dashboard, reports, filters, OTP daily cap) already used IST.
- Gaps: customer order list date and order page "Placed …" (no timeZone → UTC on Vercel), footer year (server clock), release dates parsed in server-local time.

## Changed (D-070)
- `lib/dates.ts`: `IST_TZ`, `istDayStart`, `istYmd`, `todayIST`, `istYear` (moved from `admin-data`, which re-exports).
- The four gaps fixed.
- `src/lib/timezone-guard.test.ts`: fails on `toLocale*String` with date parts and no `timeZone`, and on `getFullYear/getMonth/getDate/getDay/getHours/setHours/setDate` (DatePicker allowlisted); plus IST helper tests (00:02 IST order, midnight boundaries, year turn).
- `vitest.config.ts`: `TZ=UTC`, like Vercel.
- Release 0.16.1, D-070, architecture, plan, CLAUDE.md (conventions line).

## Verified
- tsc, lint, 220 tests (on UTC). The guard caught a deliberately bad probe file (both rules), then the probe was removed.

## Next
- P2 is complete. P3.1 error tracking (Sentry) + structured logs + alerts.
