# 2026-12-10 · P0.3 single markOrderPaid() (v0.7.4)

## Asked
- Commit P0.2 (`51b9000`) and start P0.3 from `docs/context/production-readiness-plan.md`.

## Changed (D-051)
- New `src/lib/mark-paid.ts` `markOrderPaid()`: amount check, idempotent by reference, duplicate/late-payment "Refund it" history lines, one transaction (PAID + holdStock + clear owner's cart).
- `src/lib/order-transition.ts`: unpaid/expired → PAID throws unless called with `payment` (only markOrderPaid does).
- `src/lib/order-state.ts`: `isPaidStatus()`.
- `src/actions/orders.ts` `completePayment` → markOrderPaid (dummy gateway: order total as amount, TODO P0.5).
- `src/actions/admin.ts` `updateOrderStatus(id, status, paidNote?)` / `bulkOrderStatus(..., paidNote?)` → markOrderPaid for confirmations.
- Admin UI: `OrderStatusSelect` and bulk "Mark confirmed" ask for a note (`PAID_NOTE_PROMPT`); `BulkBar` treats a `null` action result as "backed out". Bulk cancel text updated.
- Release 0.7.4, D-051, architecture, plan tracker.

## Verified
- `tsc`, lint, `npm test` (153) pass. `grep 'to: "PAID"'` → only `mark-paid.ts`.
- Scratch script vs local Postgres, 12/12: amount mismatch logged and not paid; correct payment; same reference again = no change; different reference on paid order = flagged; same payment twice concurrently = paid once, stock once; late payment with stock gone = refused + flagged; late payment with stock = paid + stock taken; admin without note refused / with note logged; COD clears the order owner's cart without a session; direct transitionOrder → PAID refused; payment on cancelled order refused. (Check 8 used the "Test Shopper" local account's cart, so its Gym Duffel cart line, if any, is gone.)
- Playwright: admin order page (1280px) — choosing Confirmed on an unpaid order opens the note prompt; dismissing it leaves "Awaiting payment"; with a note → Confirmed, history shows "Marked as paid by the shop: Bank transfer, UTR …", stock not taken twice. Customer COD order at 390px → PAID via markOrderPaid, stock taken once at placement. Test orders deleted; Gym Duffel 30 stock back to 22.

## Next
- P0.4: `PaymentEvent` + `Payment` / `Refund` tables; write the Payment row inside `markOrderPaid`.
