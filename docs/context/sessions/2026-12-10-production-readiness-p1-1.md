# 2026-12-10 · P1.1 + P1.2 Razorpay Checkout, test mode (v0.8.0)

## Asked
- Commit P0.6 (`14d798e`). Where to find Razorpay API keys; whether to whitelist an IP (no: Vercel has no fixed IP). Keys put in `.env.local` by the user; start P1.1.

## Changed (D-055)
- `razorpay` 2.9.8 added. `src/lib/razorpay.ts` (`RazorpayGateway`, `normalizeRazorpayPayment`), `src/lib/signing.ts` (hmac / safeEqual, shared), `payments.ts` (CheckoutParams union, `ownsOrderId`, wider payment status, picks Razorpay).
- `components/RazorpayCheckout.tsx`; `/pay/[orderId]` chooses the component from `gateway.checkout()`; `ensureGatewayOrder` replaces another gateway's id.
- `.env.example` (Razorpay keys), release 0.8.0, D-055, architecture, plan (P1.1 + P1.2 ticked).
- Local `.env.local`: `PAYMENT_PROVIDER=razorpay` (production still has none → test gateway).

## Verified
- tsc, lint, 166 tests (5 new in `src/lib/razorpay.test.ts`: signatures, webhooks, normalising, key secret never in checkout params).
- Playwright 390px against Razorpay test servers: Pay → Razorpay window (₹1,599) → net banking test bank "Failure" → PAYMENT_FAILED with the bank's reason → retry in the same window → "Success" → order page "Confirmed", Payment `razorpay` captured ₹1,599, stock 22 → 21. COD on the new page → PAID + pending COD row. Order with a leftover `dorder_` id → new `order_…` created on opening /pay.
- Test orders deleted, stock back to 22. The test payments stay in the Razorpay test dashboard (harmless).

## Notes
- Razorpay rejects fake-looking numbers (9999999999, 9876543210): the demo admin's phone isn't prefilled and must be typed (any realistic number in test mode).
- `checkout.js` logs two "Refused to get unsafe header" console errors: Razorpay's own, harmless.
- `npm audit`: 10 findings, none from razorpay (Prisma deps, postcss, zod); for P2.

## To switch production to Razorpay test mode (when wanted)
Vercel → Settings → Environment Variables (Production): `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (+ `RAZORPAY_WEBHOOK_SECRET` with P1.3), then redeploy.

## Next
- P1.3: `/api/webhooks/razorpay` (payment confirmed even if the customer closes the tab). Needs the webhook registered in the Razorpay dashboard (test mode) with the same secret; local testing via a tunnel or replayed payloads.
