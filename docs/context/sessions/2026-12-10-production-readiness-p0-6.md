# 2026-12-10 · P0.6 one order per checkout page (v0.7.7) — P0 complete

## Asked
- Commit P0.5 (`cd8b913`) and start P0.6 from `docs/context/production-readiness-plan.md`.

## Changed (D-054)
- Schema: `Order.checkoutKey` (unique). Migration `20261210200000_checkout_key` (via `prisma migrate diff`), applied locally.
- `src/app/checkout/page.tsx` renders a `randomUUID()` key; `CheckoutForm` sends it in a hidden input (switches to `state.checkoutKey` when the server hands out a fresh one).
- `src/actions/orders.ts`: `resumeCheckout()`; `placeOrder` checks the key first and follows the first order on a unique-index race (P2002).
- Release 0.7.7, D-054, architecture, plan tracker (P0.6 ticked, P0 marked complete), CLAUDE.md current state.

## Verified
- `tsc`, lint, `npm test` (161) pass.
- Playwright (390px): the real "Place order" request resent twice at the same moment as the original (route interception + `context.request.post`) → 1 order, stock 18 → 17, both copies got a 303 to the same `/pay/<id>`. Cancelled-order case: old page (same key) → "Your earlier order from this page was cancelled…" + new key → next tap → new order.
- The first attempt (two tabs, key copied into the second) was invalid: React reset the hidden input after hydration, so the tabs had different keys (correctly two orders). Re-ran with request replay.
- Not exercised in the browser: resubmitting the key of an already-paid order (→ order page); it's the same code path with a different redirect.
- Test orders (6) and the admin's test cart removed; Gym Duffel 30 stock back to 22.

## Notes
- "Buy now" adds to the cart and the cart is only cleared on payment, so abandoning an unpaid order then "Buy now" again gives quantity 2 (noted in D-054).

## Next
- P1.1: Razorpay in test mode. Needs from the client: Razorpay **test** Key ID, Key Secret, and a webhook secret (put in `.env.local`, never committed).
