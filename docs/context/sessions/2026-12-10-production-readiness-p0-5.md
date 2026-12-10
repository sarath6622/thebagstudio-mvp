# 2026-12-10 · P0.5 gateway interface (+ P0.7) (v0.7.6)

## Asked
- Commit P0.4 (`4a17577`) and start P0.5 from `docs/context/production-readiness-plan.md`.

## Changed (D-053)
- `src/lib/payments.ts` rewritten: Razorpay-shaped `PaymentGateway`; stateless signed-token `DummyGateway`; `PAYMENT_PROVIDER` selection; `safeEqual`.
- Schema: `Order.gatewayOrderId` (unique); `Payment.providerOrderId` no longer unique (indexed). Migration `20261210190000_gateway_order_id` (via `prisma migrate diff`), applied locally.
- New `src/lib/gateway-order.ts` (`ensureGatewayOrder`), `src/actions/test-gateway.ts` (`testGatewayCharge`).
- `src/actions/orders.ts`: `completePayment` removed → `confirmOnlinePayment`, `reportPaymentFailure`, `confirmCod`; `placeOrder` redirects to `/pay/[id]`.
- `src/lib/mark-paid.ts`: `providerOrderId` input, replay guard; `src/lib/ledger.ts` stores `providerOrderId`.
- `/pay/[orderId]` ensures the gateway order; `components/DummyGateway.tsx` uses the new actions.
- `vitest.config.ts` + `src/test/server-only-stub.ts`; `src/lib/payments.test.ts` (8 tests). `.env.example`: `PAYMENT_PROVIDER`.
- Release 0.7.6, D-053, architecture, plan tracker (P0.5 and P0.7 ticked).

## Verified
- `tsc`, lint, `npm test` (161) pass.
- DB checks: two pages opening at once → one gateway order; a correctly signed payment for order A submitted for order B → refused, nothing recorded on B.
- Playwright at 390px: place order → simulated failure ("Payment declined (simulated)" from the gateway, history "Payment failed (UPI): …") → Pay → PAID; Payment row has the gateway's amount/method and matches the order's gateway order; stock taken once. COD → PAID with a "to collect" row. Test orders removed; stock back to 22.
- Dev server restarted again after `prisma generate` (background task in this session).

## Next
- P0.6: idempotent "Place order" (checkout key; no duplicate orders on double tap). That finishes P0; then P1 (Razorpay, test mode).
