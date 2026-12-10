# 2026-12-10 · Production readiness plan + P0.1 order state machine (v0.7.2)

## Asked
- What foundations/architecture we'd choose to make the vibe-coded MVP a solid, large-scale store (Flipkart/Amazon-grade security).
- Whether to leave Next.js for plain React because of past CVEs → no (D-046).
- Whether to set up Razorpay now or fix the code first → foundation first, then Razorpay in test mode (D-048).
- Write it all down as a detailed plan → `docs/context/production-readiness-plan.md` (committed `3264147`), linked from CLAUDE.md.
- Start P0.1.

## Changed (P0.1, v0.7.2, D-049)
- New `src/lib/order-state.ts`: statuses, labels, `REVENUE_STATUSES`/`UNPAID_STATUSES`, the from → to → actor rules, `canTransition`, `nextStatuses`, `transitionError`.
- New `src/lib/order-transition.ts`: `transitionOrder()`, a guarded write that is the only writer of `Order.status`, plus `OrderTransitionError`.
- `src/lib/utils.ts` re-exports the status constants (mutable copies for Prisma `in`).
- Switched writers: `completePayment` and `cancelOrder` (`src/actions/orders.ts`), `updateOrderStatus` and `updateShipping` (`src/actions/admin.ts`; `bulkOrderStatus` goes through `updateOrderStatus`).
- `OrderStatusSelect` shows only the allowed next statuses.
- Behaviour change: unpaid → Shipped/Delivered is refused ("Confirm the order first").
- Vitest added (`npm test`); `src/lib/order-state.test.ts` has 114 cases.
- D-046, D-047, D-048, D-049 logged; release 0.7.2; plan tracker ticked.

## Verified
- `tsc --noEmit`, lint, `npm test` all pass.
- Concurrency against local Postgres (scratch script, cleaned up): two simultaneous "mark paid" transactions → one wins, one gets "just updated by someone else", stock taken once, one OrderEvent; `system` PAID → PENDING_PAYMENT refused.
- Admin order pages for pending, paid, shipped and cancelled orders render 200 on the dev server (curl with an admin cookie).
- **Not done:** clicking through the status menu in Playwright. The MCP browser was locked by another session. Next session: open `/admin/orders/<id>` at desktop width and check the menu lists only allowed moves, and that a cancelled order's menu is disabled.

## Next
- P0.2: reserve stock when the order is placed; add EXPIRED plus an expiry cron (see the plan).
- Ask the client whether they want a PACKED status.
