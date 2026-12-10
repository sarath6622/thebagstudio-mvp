# 2026-12-10 · P0.4 money ledger (v0.7.5)

## Asked
- Commit P0.3 (`a2e86ce`) and start P0.4 from `docs/context/production-readiness-plan.md`.

## Changed (D-052)
- Schema: `Payment`, `Refund`, `PaymentEvent` (+ `Order.payments`). Migration `20261210170000_payment_ledger` (generated with `prisma migrate diff` from the HEAD schema; backfills a Payment for every already-paid order). Applied locally; production gets it on the next deploy via `vercel-build`.
- New `src/lib/ledger.ts`. `src/lib/mark-paid.ts` now records gateway money first and refunds payments the order can't take; COD/manual rows inside its transaction; new input fields `provider`, `adminId`; new failure reason `bad_input`.
- `src/actions/orders.ts` passes `gateway.name`; `src/actions/admin.ts` `updateOrderStatus` passes the admin id and calls `syncLedgerForStatus`.
- Admin order page: Payment box lists payments and refunds and shows "Kept after refunds".
- `prisma/seed.ts` / `prisma/demo-data.ts`: delete ledger rows before orders; demo orders get ledger rows (and one shared payment id).
- Release 0.7.5, D-052, architecture, plan tracker.

## Verified
- `tsc`, lint, `npm test` (153) pass.
- Scratch script vs local Postgres, 17/17: wrong amount (money recorded, refund pending, not paid); correct payment; same payment again (no new row/history); second payment on a paid order (recorded + one refund even if re-sent); ledger totals; same payment twice at once (one row); two different payments at once (one confirms, other refunded); late payment on sold-out expired order; payment on cancelled order; COD to collect → collected on delivery; COD cancelled → voided; shop cancel of online order → one pending refund; manual confirmation row; PaymentEvent dedupe; order with payments can't be deleted; backfill left no paid order without a payment (652 backfilled locally from demo data).
- Playwright: Buy now → online payment → admin (1280px) cancel → Payment box shows "Online (test gateway) · UPI · ₹1,599 · Received", "Refund to send · order cancelled by the shop −₹1,599", "Kept after refunds ₹0"; history shows the refund line. Fixed amounts wrapping. Test order and its ledger rows deleted; stock back to 22.

## Gotchas
- The dev server must be restarted after `prisma generate` adds models (cached client → `db.payment` undefined → 500 on Pay). This session restarted it (now background task in this session).

## Next
- P0.5: reshape the `PaymentGateway` interface (createOrder / verifyReturn / parseWebhook / fetchPayment / refund); the dummy gateway signs its own result and reports the amount.
