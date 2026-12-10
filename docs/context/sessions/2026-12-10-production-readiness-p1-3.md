# 2026-12-10 · P1.3 Razorpay webhook (v0.8.1)

## Asked
- Commit P1.1/P1.2 (`7a72f1d`) and start P1.3.

## Changed (D-056)
- `src/app/api/webhooks/razorpay/route.ts`, `src/lib/payment-webhook.ts` (`handlePaymentEvent`), `src/lib/payment-failure.ts` (`recordPaymentFailure`, now also used by `reportPaymentFailure`).
- `ledger.ts`: `recordPaymentEvent` returns an unprocessed duplicate for retry; new `finishPaymentEvent`. No migration (PaymentEvent already had `processedAt`/`error`).
- `NormalizedEvent.refund` + Razorpay refund entity parsing. 2 more unit tests (168).
- Release 0.8.1, D-056, architecture, plan (P1.3 ticked, dashboard registration pending), CLAUDE.md.

## Verified
- Two real orders with Razorpay **test** gateway orders, then Razorpay-signed webhooks sent to localhost:
  captured with the tab closed → PAID + Payment row, stock unchanged (held at order time) · same event id again → 200 duplicate · `order.paid` for the same payment → "already paid" · bad signature / signed with the key secret → 400 · late `payment.failed` on a paid order → left PAID · failure → PAYMENT_FAILED with the bank's reason · wrong amount → not paid, Payment recorded, pending refund + history line · unknown gateway order → logged · dashboard-made refund → logged · `payment.authorized` → ignored · stored-but-crashed event redelivered → processed.
- Not yet tested with Razorpay actually calling us (needs a public URL running Razorpay; see below).
- Test orders, events and cart removed; Gym Duffel 30 stock back to 22.

## To register the webhook (user, in the Razorpay dashboard, Test mode)
Account & Settings → Webhooks → Add New Webhook: URL `https://<public site>/api/webhooks/razorpay`, secret = `RAZORPAY_WEBHOOK_SECRET`, events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`. The public site must run `PAYMENT_PROVIDER=razorpay` with the same keys (production Vercel env, or a cloudflared/ngrok tunnel to `npm run dev`).

## Next
- P1.4 refunds (admin "Refund" button → `gateway.refund`, REFUND_PENDING/REFUNDED, refund status for the customer).
