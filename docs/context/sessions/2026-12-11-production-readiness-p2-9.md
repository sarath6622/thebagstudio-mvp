# 2026-12-11 · P2.9 Rate-limit other sensitive endpoints (v0.16.0)

## Asked
- Commit + push v0.15.0 (`768f8eb`: P2.8 + the QA admin sign-in loop fix), start P2.9.

## Changed (D-069)
- `lib/limits.ts`: `LIMITS` (order, review, reviewPhotos, pincode, search, export), `hitLimit`, `requestIp`, `tryAgainIn`.
- `placeOrder`: max 3 unpaid orders holding stock per customer + 10 orders/hour (after the same-page resume).
- `submitReview`: 20/day per customer (photos limit moved into `LIMITS`).
- `/api/pincode/[pin]`: PIN format check first, then 30 per 10 min per IP → 429 + Retry-After.
- `/products`: searches 60/min per IP; over it, the query is dropped with a notice; `q` capped at 100 chars.
- CSV exports: 20/hour per admin → 429.
- Release 0.16.0, D-069, architecture, plan, CLAUDE.md.

## Verified
- tsc, lint, 215 unit tests.
- curl: 32 uncached PIN lookups → 30× 200, then 429 (Retry-After set). 62 searches → the last shows "Lots of searches from your connection…" and All products.
- Browser (390 px, new customer): orders 1–3 → /pay; order 4 → "You already have unpaid orders waiting…". Test customer, orders and held stock cleaned up; rate-limit rows cleared.
- QA serves v0.15.0 (admin sign-in fix live; the user still to confirm by signing in).

## Next
- P2.10 India time.
