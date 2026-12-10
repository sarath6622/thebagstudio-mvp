# 2026-12-10 · P0.2 stock held at order time + order expiry (v0.7.3)

## Asked
- Commit P0.1 (`a038694`) and start P0.2 from `docs/context/production-readiness-plan.md`.
- Unlock the Playwright browser (held by a VS Code Claude session from 9 Dec; the user closed it) and finish the browser test.

## Changed (D-050)
- Schema: `Order.stockReserved Boolean @default(false)`, `Order.reservedUntil DateTime?`, index `(status, reservedUntil)`. Migration `20261210150000_order_stock_reservation` (generated with `prisma migrate diff` from the HEAD schema because `migrate dev` fails on the local prisma-dev DB; backfills `stockReserved = true` for paid statuses). Applied locally with `migrate deploy`; production gets it via `vercel-build`.
- New status `EXPIRED` in `src/lib/order-state.ts` (+ label, badge, admin filter chip, admin order page line, tests: 153 now).
- New `src/lib/stock.ts` (hold/release, 15-min hold), `src/lib/order-expiry.ts` (sweep + throttled `after()` sweep), `src/app/api/cron/expire-orders/route.ts`, `vercel.json` (daily cron).
- `src/actions/orders.ts`: `placeOrder` holds stock in the create transaction; `completePayment` no longer decrements (holds only if not held); `cancelOrder` releases; new `retryOrder`.
- `src/actions/admin.ts` `updateOrderStatus` uses hold/release.
- Customer order page: "held until" time on unpaid orders; Expired panel with "Try again" / sold-out message.
- `prisma/demo-data.ts` sets `stockReserved` for paid demo orders. `.env.example`: `CRON_SECRET`.
- Release 0.7.3, D-050, architecture, plan tracker.

## Verified
- `tsc`, lint, `npm test` (153) pass.
- Scratch script against local Postgres: 12/12 checks (hold once under concurrency, sweep twice concurrently → released once, retry, pay without double take, sweep ignores paid, cancel releases once, out-of-stock → no order, legacy order takes stock on pay, payment-vs-expiry race consistent). Test orders removed.
- Playwright at 390×844 as admin `9999999999` (this also closes the P0.1 browser check): expired order → panel + Try again → PENDING_PAYMENT, stock 22→21 → "held until 8:57 pm" → Cancel → stock 22. Buy now → checkout → order placed (stock 21, hold set) → simulated failure (still held) → Pay (PAID, stock still 21, hold cleared). Admin at 1280px: status menu lists only Confirmed/Shipped/Delivered/Cancelled; cancel → "Stock returned", stock 22. Test orders deleted afterwards.
- Cron endpoint returns 401 without/with a wrong secret.

## Notes / gotchas
- The user's dev server on :3000 had stopped when the old session's tab was closed; this session started `npm run dev` in the background.
- Playwright screenshots must be saved under the project (`.playwright-mcp/`, gitignored).

## Next
- **Before deploying v0.7.3:** set `CRON_SECRET` in Vercel → Production (else the daily cron is refused; the in-app sweep still works).
- P0.3: single `markOrderPaid()`.
- Still to ask the client: PACKED status? Is 15 minutes the right hold?
