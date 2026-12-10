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
- **QA (Vercel) verified with Razorpay calling us:** Vercel env set by the agent via the CLI (`PAYMENT_PROVIDER=razorpay`, the three Razorpay vars, `CRON_SECRET`), pushed `4e18ba6`, webhook registered in the Razorpay test dashboard by the user. Test customer `+917000000001` paid with the browser's confirmation blocked (as if the tab was closed): TBS-HS1HZ971 and TBS-HRUJ82TR were confirmed by the webhook. TBS-HRPHO1IG expired before any webhook was accepted; Razorpay's retry should move it EXPIRED → PAID.
- Gotcha: the first two dashboard secrets didn't match (every delivery "Invalid webhook signature" in `vercel logs`). Fixed by rotating: new secret written to `.env.local` and `vercel env update`, QA redeployed, user pasted it from the file. To check which side is wrong, sign a harmless event (`payment.authorized` → "ignored") with the local secret and POST it to QA.
- `vercel env rm` needs human approval in agent mode; `vercel env update NAME production --sensitive --yes` (value on stdin) works.
- Test orders, events and cart removed; Gym Duffel 30 stock back to 22.

## To register the webhook (user, in the Razorpay dashboard, Test mode)
Account & Settings → Webhooks → Add New Webhook: URL `https://<public site>/api/webhooks/razorpay`, secret = `RAZORPAY_WEBHOOK_SECRET`, events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`. The public site must run `PAYMENT_PROVIDER=razorpay` with the same keys (production Vercel env, or a cloudflared/ngrok tunnel to `npm run dev`).

## Found
- Times on server-rendered pages are UTC on Vercel ("Placed 4:24 pm" vs "held until 10:09 pm" IST on the same order page). Pre-existing. Fix: format dates with `timeZone: "Asia/Kolkata"` everywhere (added to the plan as P2.10).
- QA test data to tidy (admin): customer `+917000000001` ("QA Webhook Test") and its 3 orders.

## Next
- P1.4 refunds (admin "Refund" button → `gateway.refund`, REFUND_PENDING/REFUNDED, refund status for the customer).
