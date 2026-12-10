# 2026-12-10 · P1.4 Refunds (v0.8.2)

## Asked
- Verify the QA webhook (done; see the P1.3 log), commit docs (`81736c2`), start P1.4.

## Changed (D-057)
- Migration `20261210220000_refund_sending`: Refund `sentAt`, `processedAt`, `error`.
- `src/lib/refunds.ts` (new): `sendRefund`, `sendPendingRefunds`, `retryRefund`, `recordManualRefund`, `MANUAL_PROVIDERS`.
- `ledger.ts`: `requestRefund` (partial, payment row lock, automatic once per payment), `refundable()`, `RefundError`, `orderLedger.refundFailed`.
- Gateway interface: `refund(pid, amount, { reason, ref })` → `NormalizedRefund`; `listRefunds(pid)`; `NormalizedRefund.ref`. Razorpay: normal speed, our id in notes, readable errors (the SDK sometimes rejects with only `{ statusCode }`).
- Webhook refund events settle rows (by refund id or notes ref; ignores earlier attempts of a retried refund).
- `markOrderPaid` sends its refunds at once; admin cancel sends after the transaction; `FormState.warning` (status select keeps the new status and alerts).
- UI: `components/admin/RefundControls.tsx` (Refund… form, Send now / Retry / Mark paid back), admin order Payment box states, dashboard "refunds need a look" alert, customer order page refunds (cash wording, oldest first). Cancel confirmations mention refunds.
- `order-state.ts` comment: refunds aren't statuses.
- Release 0.8.2, D-057, architecture, plan (P1.4 ticked), CLAUDE.md.

## Verified
- tsc, lint, 168 unit tests. Temporary DB race tests (deleted after): two ₹70 refunds of ₹100 at once → one; automatic refunds at once → one row; partials up to the payment, not beyond; one refund sent three times at once → one gateway refund + one history line; COD can't be sent; uncollected COD can't be refunded.
- Playwright against Razorpay test: two real payments; admin partial ₹500 then the remaining ₹1,099 (Razorpay `rfnd_…`, button disappears at ₹0); admin cancel of a paid order → ₹1,599 refund sent automatically + history; a fake Razorpay payment → "Refund not sent" with a readable 404 error, Send now, dashboard alert; signed refund webhooks (processed, repeat, failed → Retry, matched by notes only, dashboard-made); cash refund recorded; customer order page at 390px.
- Local test data removed; stock back to 22. Refunds remain in the Razorpay test dashboard.

## Notes
- Razorpay test refunds start as `pending` ("processing"); only the webhook marks them processed, so locally (no webhook) they stay processing.
- Reports/revenue don't subtract refunds yet (revenue = paid order totals). Worth doing with P1.5 or the reports work.

## Next
- P1.5 daily reconciliation (Razorpay payments of the last 48h vs our Payment rows; fixes missed webhooks).
