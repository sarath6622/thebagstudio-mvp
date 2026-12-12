# Production readiness plan

Written 2026-12-10 after a review of the vibe-coded MVP (v0.7.1). The goal is to make the store safe to take
real orders and real money, and to scale on load, **without a rewrite**.

**How to use this file (for any future session):**
1. Read this file plus `CLAUDE.md`, `architecture.md` and `decisions.md` before starting.
2. Work **one item at a time, in order** (P0 → P1 → …). Within a phase, the listed order matters; items list their dependencies.
3. When an item is done: tick its box in the tracker below, write the date and version, add a decision (`D-0xx`) to
   `decisions.md` if the item says so, add a release-notes entry in `src/data/releases.ts` for anything a shop owner
   would notice, update `architecture.md`, and write a session log. Then typecheck, lint and test live (CLAUDE.md rules).
4. If an item turns out to be wrong or unnecessary, don't delete it. Mark it `~~struck~~` with the reason, so nothing is silently lost.
5. Evidence lines (`file:line`) were correct on 2026-12-10 (commit `300265e`). Re-check them before editing; code moves.

## Decisions already taken (don't relitigate)

- **Stay on Next.js** (not plain React + a separate backend). Plain React still needs a server for auth, orders and payments.
  Hand-writing that adds risk instead of removing it. The known CVEs are patched in the version we're on:
  CVE-2025-29927 (middleware bypass) and CVE-2025-55182 "React2Shell" (RCE in React Server Components, fixed in Next 15.5.7+).
  We're on `next@15.5.29`. Our defence is fast patching (P3.3) and never relying on middleware alone (P2.6). Logged as **D-046**.
- **Modular monolith, not microservices.** One Next.js app, with modules separated by folder (`src/lib/<module>`).
  It scales via Vercel (serverless) + Neon (Postgres) + caching + background jobs. Don't split into services until a
  specific module proves it needs to. Logged as **D-047**.
- **The payment gateway is Razorpay.** The account and KYC are with the client. Build the order/payment foundation (P0) **first**,
  then integrate Razorpay in **test mode** right after (P1). Switch to live keys only at launch (P5). Logged as **D-048**.

## Tracker

| ID | Item | Phase | Status |
|----|------|-------|--------|
| P0.1 | Order state machine (one place that allows/denies status moves) | Orders & payments foundation | ☑ 2026-12-10 · v0.7.2 · D-049 |
| P0.2 | Reserve stock when the order is placed; expire unpaid orders | Orders & payments foundation | ☑ 2026-12-10 · v0.7.3 · D-050 |
| P0.3 | Single `markOrderPaid()`: the only code path that sets PAID | Orders & payments foundation | ☑ 2026-12-10 · v0.7.4 · D-051 |
| P0.4 | `PaymentEvent` table (each gateway event processed once) + `Payment`/`Refund` ledger | Orders & payments foundation | ☑ 2026-12-10 · v0.7.5 · D-052 |
| P0.5 | Reshape `PaymentGateway` interface for real gateways | Orders & payments foundation | ☑ 2026-12-10 · v0.7.6 · D-053 |
| P0.6 | Idempotent "Place order" (no duplicate orders on double tap) | Orders & payments foundation | ☑ 2026-12-10 · v0.7.7 · D-054 |
| P0.7 | Remove client-trusted payment success (`completePayment` outcome) | Orders & payments foundation | ☑ 2026-12-10 · v0.7.6 · D-053 (done with P0.5) |
| P1.1 | Razorpay order creation + Checkout on `/pay` (test mode) | Razorpay | ☑ 2026-12-10 · v0.8.0 · D-055 |
| P1.2 | Server-side signature verification on return from checkout | Razorpay | ☑ 2026-12-10 · v0.8.0 · D-055 |
| P1.3 | `/api/webhooks/razorpay`: signed, idempotent webhook | Razorpay | ☑ 2026-12-10 · v0.8.1 · D-056 (verified on QA) |
| P1.4 | Refunds from the admin order page (+ auto-refund on oversell) | Razorpay | ☑ 2026-12-10 · v0.8.2 · D-057 |
| P1.5 | Daily reconciliation job (our orders vs Razorpay payments) | Razorpay | ☑ 2026-12-10 · v0.8.3 · D-058 |
| P2.1 | Revocable, database-backed sessions | Auth & security | ☑ 2026-12-10 · v0.9.0 · D-059 |
| P2.2 | Admin: separate login with TOTP 2FA, short sessions, demotion works | Auth & security | ☑ 2026-12-10 · v0.10.0 · D-060 (IP allowlist not done: optional) |
| P2.3 | Admin audit log | Auth & security | ☑ 2026-12-10 · v0.11.0 · D-061 |
| P2.4 | OTP abuse protection: per-IP + global limits, CAPTCHA | Auth & security | ☑ 2026-12-10 · v0.12.0 · D-062 (Turnstile needs real keys in Vercel) |
| P2.5 | Kill demo mode in production (boot guard) | Auth & security | ☑ 2026-12-10 · v0.13.0 · D-063 (remove the PIN code at P5.5) |
| P2.6 | Every Server Action / API route: zod input + own auth check (audit) | Auth & security | ☑ 2026-12-10 · v0.13.1 · D-064 |
| P2.7 | Security headers + CSP | Auth & security | ☑ 2026-12-11 · v0.14.0 · D-065 (report-only; set CSP_ENFORCE=true once QA logs are clean) |
| P2.8 | Upload hardening (type sniffing, size, separate origin) | Auth & security | ☑ 2026-12-11 · v0.15.0 · D-067 |
| P2.9 | Rate limiting on sensitive actions (reviews, checkout, search, PIN API) | Auth & security | ☑ 2026-12-11 · v0.16.0 · D-069 |
| P2.10 | Show all times in India time (server renders UTC on Vercel; format with `timeZone: "Asia/Kolkata"`) | Correctness | ☑ 2026-12-12 · v0.16.1 · D-070 |
| P3.1 | Error tracking (Sentry) + structured logs + alerts | Ops | ☑ 2026-12-12 · v0.17.0 · D-071 (needs the Sentry DSN / ALERT_WEBHOOK_URL in Vercel: docs/context/monitoring-setup.md) |
| P3.2 | Tests: unit (state machine, pricing, payments) + E2E checkout | Ops | ☑ 2026-12-12 · v0.18.0 · D-073 (found and worked around the "Saving…" hang, D-072) |
| P3.2b | Upgrade to Next.js 16 (Next 15 security support ends 31 Jan 2027) | Ops | ☑ v0.19.0 |
| P3.3 | CI on every PR + Dependabot + `npm audit` gate | Ops | ☑ v0.19.1 (local CI) |
| P3.4 | Staging environment (Neon branch + Vercel preview with test keys) | Ops | ☑ v0.20.0 |
| P3.5 | Uptime checks + health endpoint | Ops | ☑ 2026-12-12 · v0.20.1 · D-077 (Better Stack monitors still to create) |
| P4.1 | Catalog caching (stop `force-dynamic` on hot pages) | Scale | ☑ 2026-12-12 · v0.21.0 · D-078 |
| P4.2 | DB connection pooling + query/index review under load | Scale | ☑ 2026-12-12 · v0.21.1 · D-079 (search index and read replica not needed yet) |
| P4.3 | Background job queue (SMS, emails, invoices, webhook processing, expiry) | Scale | ⏸ deferred 2026-12-12 · D-080 (until order notifications are built) |
| P4.4 | Load test + flash-sale plan | Scale | ☐ |
| P5.1 | Compliance: DPDP Act (privacy policy, consent, deletion), terms, refund policy | Launch | ☑ 2026-12-12 · v0.22.0 · D-081 (owner must fill in business details + confirm policies: docs/context/compliance.md) |
| P5.2 | GST-compliant invoices with sequential numbering | Launch | ☑ 2026-12-12 · v0.23.0 · D-082 (owner: GSTIN, HSN codes + rates per product, accountant to confirm the rules) |
| P5.3 | Backups + tested point-in-time restore | Launch | ☐ |
| P5.4 | Real SMS (MSG91 DLT) live | Launch | ☐ |
| P5.5 | Razorpay live keys + launch checklist | Launch | ☐ |

**Launch blockers:** all of P0, P1.1–P1.4, P2.1–P2.6, P3.1, P3.2 (at least the checkout E2E), P3.2b (Next 16), P5.1–P5.5.
Everything else can ship in the first weeks after launch.

---

## P0 · Orders & payments foundation

Why first: the Razorpay integration (P1) plugs into these pieces. If they're built after Razorpay, the integration has
to be written twice. All of P0 can be built and tested with the existing dummy gateway.

### P0.1 Order state machine
- **Problem:** `Order.status` is a plain string (`prisma/schema.prisma`, `model Order`). Rules about which status moves are
  allowed are scattered: `updateOrderStatus` in `src/actions/admin.ts:155-200` has ad-hoc checks ("cancelled can't be
  reopened", "paid can't go back to unpaid"), and `completePayment` in `src/actions/orders.ts:79` has its own. A late or
  duplicate webhook could move SHIPPED back to PAID.
- **Change:** create `src/lib/order-state.ts` with:
  - the full list of statuses: `PENDING_PAYMENT`, `PAYMENT_FAILED`, `PAID`, `SHIPPED`, `DELIVERED`, `CANCELLED`, plus new
    `EXPIRED` (unpaid order timed out, see P0.2), `REFUND_PENDING` and `REFUNDED` (see P1.4). Consider `PACKED` (ask the client).
  - a transition table `ALLOWED: Record<Status, Status[]>`, and `assertTransition(from, to)` that throws a typed error.
  - who may perform each move (customer / system / admin / webhook).
  - Use it in **every** place that writes `status`: `completePayment`, `updateOrderStatus`, `bulkOrderStatus`, and the
    future webhook. Update with a guarded write (`updateMany({ where: { id, status: from } })` and check `count === 1`) so
    two concurrent writers can't both win.
- **Keep in sync:** `ORDER_STATUS_LABEL`, `StatusBadge`, admin filters (`src/app/admin/orders/page.tsx:39-40`), customer order
  page steps (`src/app/orders/[id]/page.tsx:12`), admin order page `STEP_OF` (`src/app/admin/orders/[id]/page.tsx:18`), and the
  schema comment on `status`.
- **Done when:** no file other than `order-state.ts` decides whether a status move is legal. Unit tests cover every allowed
  and every forbidden pair.
- **Decision:** log as D-0xx ("Order state machine").
- **Done 2026-12-10 (v0.7.2, D-049):** `src/lib/order-state.ts` + `src/lib/order-transition.ts`; all writers switched (`completePayment`, `cancelOrder`, `updateOrderStatus`/`bulkOrderStatus`, `updateShipping`). EXPIRED/REFUND_PENDING/REFUNDED deliberately **not** added yet: each is added by the item that produces it (P0.2, P1.4). Follow the checklist in architecture.md ("Order state machine") when adding them. PACKED: still to ask the client. Admin keeps one-step undo and cancel-after-delivery (see D-049). Tests: `src/lib/order-state.test.ts` (114 cases) + a manual concurrency check against Postgres.

### P0.2 Reserve stock when the order is placed; expire unpaid orders
- **Problem:** stock is only taken **after** payment (`src/actions/orders.ts:98-105`). With a real gateway, a customer can pay
  for an item that sold out meanwhile. The order then fails with "just went out of stock" after their money was taken.
- **Change:**
  - In `placeOrder` (same file, before `gateway.createSession`), decrement stock inside a transaction using the existing
    guarded pattern (`updateMany where stock >= qty`). Fail with a clear message if not enough is left. This keeps the
    "no overselling" guarantee.
  - Add `Order.reservedUntil DateTime?` (≈ 15 min; make it a constant).
  - Expiry: a job (P4.3; until then a Vercel Cron route `/api/cron/expire-orders` protected by `CRON_SECRET`) that finds
    `PENDING_PAYMENT`/`PAYMENT_FAILED` orders past `reservedUntil` and moves them to `EXPIRED`, restoring stock in the same
    transaction. Use guarded status updates (P0.1) so a payment arriving at the same moment wins cleanly.
  - If a payment **does** arrive for an `EXPIRED` order: re-reserve stock if available and mark PAID. Otherwise mark it
    `REFUND_PENDING` and trigger a refund (P1.4). Never silently lose money.
  - Remove the stock decrement from `completePayment`/`markOrderPaid`. Adjust `updateOrderStatus` (`admin.ts:163-185`),
    which currently takes stock on unpaid→paid and returns it on cancel: stock is now already held, so only `CANCELLED`/`EXPIRED`
    return it.
  - A retry on `/pay` for a `PAYMENT_FAILED` order keeps the same reservation (extend `reservedUntil` once, capped).
  - COD: reserve at order time too. COD orders go straight to PAID ("Confirmed") as today, via `markOrderPaid`.
- **Done when:** stock is never decremented twice or returned twice for one order (unit test with concurrent calls), and an
  unpaid order releases its stock after the timeout.
- **Done 2026-12-10 (v0.7.3, D-050):** `Order.stockReserved` + `reservedUntil` (migration `20261210150000_order_stock_reservation`), `src/lib/stock.ts`, `src/lib/order-expiry.ts`, `/api/cron/expire-orders` + `vercel.json` (daily; Hobby limit) plus a once-a-minute `after()` sweep from the root layout and a sweep at the start of `placeOrder`. Customer "Try again" on expired orders (`retryOrder`). Differences from the plan above: payment failures do **not** extend the hold (a late payment after expiry is handled by EXPIRED → PAID instead); the out-of-stock-after-payment refund is left as TODO(P1.4). **Before deploying:** set `CRON_SECRET` in Vercel (Production). Verified: 12 lifecycle/race checks against Postgres (scratch script, incl. payment vs expiry race) + Playwright at 390px (expired → try again → cancel; place → failed payment → pay; admin cancel), stock back to its start value each time.

### P0.3 Single `markOrderPaid()`
- **Change:** `src/lib/orders/mark-paid.ts` (or similar) exporting `markOrderPaid(tx, { orderId, gatewayPaymentId, amount, method, source })`.
  - Checks the amount equals `order.total` exactly (paise). A mismatch is logged and alerted, and the order is **not** marked paid.
  - Applies the P0.1 transition guard, writes the `Payment` row (P0.4), logs an `OrderEvent`, clears those items from the cart,
    and calls `revalidatePath`.
  - Idempotent: calling it twice for the same `gatewayPaymentId` is a no-op that returns success.
  - It's the **only** writer of `status: "PAID"`. Grep for `"PAID"` writes after the change to prove it.
- Callers: the checkout return handler (P1.2), the webhook (P1.3), COD confirmation, and the admin "Mark confirmed" action (manual
  bank transfer, with `source: "admin"` plus a required note).
- **Done 2026-12-10 (v0.7.4, D-051):** `src/lib/mark-paid.ts`. Differences from the sketch above: it runs its own transaction (no `tx` argument) because it also logs failure lines outside the rolled-back work and revalidates; idempotency uses `Order.paymentRef` until P0.4 adds the `Payment` row (add that write inside `markOrderPaid`'s transaction); `gatewayPaymentId` is called `reference`. Callers wired: payment page (`completePayment`), COD, admin single + bulk confirm. Enforced by a runtime check in `transitionOrder`. Verified: 12 checks against Postgres (scratch script) + Playwright (admin confirm: dismissing the prompt changes nothing, note saved in history; COD order at 390px).

### P0.4 `PaymentEvent` table + payment/refund ledger
- **Schema (one migration):**
  - `PaymentEvent { id, provider, eventId @unique, type, payload Json, receivedAt, processedAt?, error? }`. The webhook inserts
    first. A unique-constraint violation means "already seen, return 200". This is what makes webhooks idempotent.
  - `Payment { id, orderId, provider, providerOrderId @unique, providerPaymentId @unique?, amount Int, method, status, createdAt }`.
    It's append-only: statuses move forward, rows are never deleted.
  - `Refund { id, paymentId, providerRefundId @unique?, amount Int, reason, status, createdBy, createdAt }`.
  - Keep `Order.paymentMethod`/`paymentRef` for display (the admin tables use them), set from the Payment row.
- **Done when:** every rupee in or out has a row, and the order total is always derivable from Payment minus Refund rows.
- **Done 2026-12-10 (v0.7.5, D-052):** migration `20261210170000_payment_ledger` (with a backfill for already-paid orders), `src/lib/ledger.ts`, wired into `markOrderPaid` (money recorded first; unacceptable payments get a pending refund) and the admin status change (COD collected on delivery / voided on cancel; captured payments refunded on cancel). Differences from the sketch: `providerOrderId` is nullable (COD/manual have none); `PaymentEvent` is unique on `(provider, eventId)`; COD has `pending` / `voided` statuses; one full refund per payment for now (partial refunds come with P1.4). Admin order page lists payments and refunds. Verified: 17 checks against Postgres + Playwright (online payment → admin cancel → "Refund to send" shown).

### P0.5 Reshape the `PaymentGateway` interface
- **Problem:** `src/lib/payments.ts` has `verify({ orderId, outcome, method })`, which is shaped for the dummy. Razorpay needs
  a gateway order id, a payment id and a signature, plus webhooks.
- **New interface (sketch):**
  ```ts
  interface PaymentGateway {
    name: "dummy" | "razorpay";
    createOrder(o: { orderId: string; number: string; amount: number }): Promise<{ providerOrderId: string; checkout: CheckoutParams }>;
    verifyReturn(input: unknown): Promise<{ ok: true; providerOrderId: string; providerPaymentId: string } | { ok: false; reason: string }>;
    parseWebhook(rawBody: string, headers: Headers): Promise<{ ok: true; event: NormalizedEvent } | { ok: false }>;
    fetchPayment(providerPaymentId: string): Promise<NormalizedPayment>;   // for reconciliation and double-checks
    refund(providerPaymentId: string, amount: number, note: string): Promise<{ providerRefundId: string }>;
  }
  ```
- Rework `DummyGateway` to the same interface. For "success", it has to sign its own payload with a server secret, so the
  dummy flow goes through the same verify path as real payments.
- Pick the gateway with env `PAYMENT_PROVIDER=dummy|razorpay`. Refuse to boot in production with `dummy` once launched (P5.5).
- **Done 2026-12-10 (v0.7.6, D-053):** as sketched, plus `checkout()` split out of `createOrder`, `Order.gatewayOrderId` (one gateway order per order, `src/lib/gateway-order.ts`), and a replay guard in `markOrderPaid` (payment must be for the order's gateway order). Test gateway signs its own order/payment tokens. Verified: 8 unit tests (`src/lib/payments.test.ts`: forged signature, edited amount, wrong gateway order, unknown order, failed payment, webhook signature/malformed, refund) + DB checks (replay refused, concurrent page loads → one gateway order) + Playwright (fail then pay at 390px; COD).

### P0.6 Idempotent "Place order"
- **Problem:** a double tap or network retry on "Place order" can create two orders.
- **Change:** generate an idempotency key when the checkout page renders (hidden input), and store it on `Order.checkoutKey String @unique`.
  On a duplicate, redirect to the existing order's `/pay` instead of creating a new one. Also disable the button while pending (UI).
- **Done 2026-12-10 (v0.7.7, D-054):** as planned, plus: paid → order page; cancelled/expired → error + fresh key; concurrent duplicates handled by the unique index. Verified in Playwright by resending the real "Place order" request twice at the same moment as the original → 1 order, stock taken once, both copies redirected to its `/pay`; and the cancelled-order case.
- **Phase P0 complete (2026-12-10, v0.7.2–v0.7.7).** Next: P1.1 Razorpay in test mode (needs the client's test Key ID / Key Secret / webhook secret in `.env.local`).

### P0.7 Remove client-trusted payment success
- **Problem:** `completePayment(orderId, method, outcome)` (`src/actions/orders.ts:79`) accepts `"success"` from the browser.
  With a real gateway, anyone could mark an order paid without paying.
- **Change:** delete the `outcome` parameter. The `/pay` page only starts checkout. Paid status comes only from P1.2 (signed return)
  or P1.3 (webhook), both through `markOrderPaid`.
- **Done with P0.5 (v0.7.6, D-053):** `completePayment` is gone; `confirmOnlinePayment` accepts only a gateway-signed return and takes the amount from the gateway.

---

## P1 · Razorpay (test mode now, live at P5.5)

Needs: P0 done. Env (in `.env.local` and Vercel, never committed): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
`RAZORPAY_WEBHOOK_SECRET`. Add them to `.env.example` with empty values. Use the official `razorpay` npm package server-side.
The key secret never reaches the browser; only the key id does.

### P1.1 Order creation + Checkout
- `RazorpayGateway.createOrder` → `orders.create({ amount, currency: "INR", receipt: order.number, notes: { orderId } })`.
  Save `providerOrderId` on a `Payment` row (status `created`).
- `/pay/[orderId]` loads Razorpay Checkout (`https://checkout.razorpay.com/v1/checkout.js`; allow it in the CSP, P2.7). Prefill
  name/phone. Keep the existing COD option on the page.
- UPI intent works on mobile out of the box. Test it on a phone-sized viewport.
- **Done 2026-12-10 (v0.8.0, D-055):** `src/lib/razorpay.ts` (`RazorpayGateway`, official SDK 2.9.8), `components/RazorpayCheckout.tsx`, `/pay` picks the component from `gateway.checkout()`. The gateway order id stays on `Order.gatewayOrderId` (D-053), not a `created` Payment row as sketched above: Payment rows are only for money that arrived. No CSP exists yet, so nothing to allow; P2.7 must allow `checkout.razorpay.com` (script + frame) and `api.razorpay.com` (frame, popup). Verified in Playwright at 390px against Razorpay **test** servers: net banking failure (recorded with the bank's reason, hold kept) → retry in the same window → success → PAID, `razorpay` Payment captured, stock taken once; COD on the new page; a leftover test-gateway id is replaced. Note: Razorpay refuses obviously fake phone numbers (9999999999, 9876543210), so the prefill is dropped for the demo admin; real numbers prefill.

### P1.2 Signature verification on return
- The Checkout `handler` posts `razorpay_order_id`, `razorpay_payment_id` and `razorpay_signature` to a Server Action.
- Verify: `HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET) === signature` (timing-safe compare). Then `fetchPayment` to
  confirm `status === "captured"` (or capture it, depending on account settings; prefer auto-capture) and that the amount matches.
  Then `markOrderPaid`.
- On failure or dismissal, show the existing failed/retry UI. The order stays `PAYMENT_FAILED`/`PENDING_PAYMENT` until expiry.
- **Done 2026-12-10 with P1.1 (v0.8.0, D-055):** this path already existed from P0.5 (`confirmOnlinePayment` → `gateway.verifyReturn` → `markOrderPaid`); P1.1 added `RazorpayGateway.verifyReturn` (timing-safe HMAC with the key secret, then `payments.fetch`; amount must be INR and equal the order total in `markOrderPaid`). Unit tests: `src/lib/razorpay.test.ts`. **Auto-capture must stay on** in the Razorpay account (it is, verified: test payment arrived `captured`); an `authorized` payment is not treated as paid (TODO in `confirmOnlinePayment`; the webhook/reconciliation can capture later if ever needed).

### P1.3 Webhook `/api/webhooks/razorpay`
- A route handler that reads the **raw** body (needed for the signature) and verifies the `X-Razorpay-Signature` HMAC with
  `RAZORPAY_WEBHOOK_SECRET`. Insert into `PaymentEvent` (P0.4): if it's a duplicate, return 200 immediately.
- Handle `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
- Must succeed even if the customer closed the tab: that's the whole point. Respond fast (< 5s). Move heavy work to the job queue once P4.3 exists.
- Not behind middleware/auth. Its only auth is the signature. Excluded from the CSRF/origin check by being a route handler, not a Server Action.
- Register the URL in the Razorpay dashboard (test mode). For local testing, use a tunnel (cloudflared/ngrok) or replay saved payloads.
- **Done 2026-12-10 (v0.8.1, D-056):** `src/app/api/webhooks/razorpay/route.ts` (raw body, 512 KB cap, 404 unless Razorpay is the active gateway) → `gateway.parseWebhook` → `recordPaymentEvent` → `handlePaymentEvent` (`src/lib/payment-webhook.ts`) → `finishPaymentEvent`. Events: `payment.captured` / `order.paid` → `markOrderPaid`; `payment.failed` → `recordPaymentFailure` (`src/lib/payment-failure.ts`, now shared with the checkout callback); `refund.processed` / `refund.failed` → move a pending Refund row (by `providerRefundId`; rows get that id with P1.4). A redelivered event is skipped only if it was processed; a crashed one is retried. No job queue yet (processing is a few queries). Verified locally with Razorpay-signed requests against real test gateway orders (11 cases + crash-retry, see session log). **QA verified 2026-12-10:** webhook registered for https://thebagstudio-mvp.vercel.app/api/webhooks/razorpay (Razorpay test mode); payments with the browser confirmation blocked were confirmed by the webhook. Real production (from the week of 2026-12-14) needs its own registration and secret.

### P1.4 Refunds
- Admin order page: a "Refund" button with full or partial amount and a required reason. Calls `gateway.refund`, writes a `Refund`
  row and sets `REFUND_PENDING`. The webhook sets `REFUNDED`. Cancelling a paid order offers a refund in the same step.
- Auto-refund when a payment arrives for an order that can't be fulfilled (P0.2 edge case), plus an admin alert.
- Show refund status on the customer's order page.
- **Done 2026-12-10 (v0.8.2, D-057):** differs from the sketch: **no REFUND_PENDING / REFUNDED order statuses**. Refund state lives on Refund rows (an order can be partly refunded and still delivered), shown in the admin Payment box, the customer's order page and a dashboard alert. `src/lib/refunds.ts` (`sendRefund` with a claim + "already at the gateway?" check via `listRefunds` and our row id in the refund notes; `sendPendingRefunds`, `retryRefund`, `recordManualRefund`), `ledger.requestRefund` (partial amounts, row lock on the payment, automatic refunds once per payment), webhook `refund.processed/failed` settles rows (by refund id, or by our id in the notes). Admin cancel sends refunds after the transaction; `markOrderPaid`'s refuse-and-refund sends at once. Cash/hand-confirmed payments: "Record refund" / "Mark paid back". Migration `20261210220000_refund_sending` (`sentAt`, `processedAt`, `error`). Verified: 5 DB race tests (temporary) + Playwright against Razorpay test: partial ₹500 then the rest, cancel → auto refund, unknown payment → readable error + dashboard alert + Send now, signed refund webhooks (processed / repeat / failed / matched by notes / dashboard-made), cash refund, customer view at 390px.

### P1.5 Daily reconciliation
- A cron job compares Razorpay payments from the last 48h against our `Payment` rows. It flags: paid at Razorpay but not PAID with
  us (missed webhook → fix it automatically via `markOrderPaid`), and amount mismatches. Results go to an admin "Payment issues"
  list and an alert.
- **Done 2026-12-10 (v0.8.3, D-058):** `src/lib/reconcile.ts` (`decide()` pure + unit-tested; `reconcilePayments()`), `gateway.listPayments`, `/api/cron/reconcile` (daily 02:30 UTC, `CRON_SECRET` via `src/lib/cron-auth.ts`), models `PaymentIssue` + `ReconciliationRun` (migration `20261210230000_payment_reconciliation`), admin `/admin/payments` (Check now, Mark resolved, recent checks), sidebar badge, dashboard banner. Also settles refunds still pending 30 min after sending (`settleRefund`, shared with the webhook). Payments are tagged with `SITE_ID` (Razorpay notes) so deployments sharing a test account skip each other's payments. Verified locally against Razorpay test: a payment with the browser confirmation blocked (no webhook locally) was recorded by Check now; QA's untagged payments flagged as unknown orders; re-run → no duplicates; Mark resolved; a refund with a backdated `sentAt` settled from Razorpay; cron 401 without the secret. **Phase P1 complete (2026-12-10, v0.8.0–v0.8.3).**

---

## P2 · Auth & security

### P2.1 Revocable, database-backed sessions
- **Problem:** `src/lib/session.ts` issues 30-day HS256 JWTs carrying `{ uid, role, phone }`. You can't log a user out
  everywhere or revoke a stolen cookie. The `role` in the token is trusted by middleware (`src/middleware.ts:19`).
  (`requireAdmin` in `src/lib/auth.ts` does re-read the role from the DB, which is good; keep that.)
- **Change:** a `Session { id, tokenHash @unique, userId, createdAt, lastSeenAt, expiresAt, revokedAt?, ip?, userAgent? }` table.
  The cookie holds a random 32-byte token; the DB stores only its SHA-256.
  - Middleware (edge) can't easily query Prisma, so keep it as a cheap redirect only, using a short signed hint cookie or just
    "has cookie". The real check stays in layouts/actions (`getUser`). That matches P2.6.
  - Customer sessions: 30 days, sliding. Admin: see P2.2.
  - "Log out of all devices" on the account page. Revoke all sessions when the phone number changes or the role changes.
  - Cookie flags: `httpOnly`, `secure`, `sameSite=lax`, `__Host-` prefix.
- **Done when:** deleting a Session row logs that device out on its next request.

### P2.2 Admin login hardening
- **Problems:**
  - Admins log in with the same phone OTP as customers.
  - `ADMIN_PHONES` **promotes** users on login (`src/actions/auth.ts:44-46`) but never demotes, so removing a number from the env
    leaves them admin.
  - There's no 2FA.
- **Change:**
  - Admin role managed in the DB, not env. Seed the first owner once, then manage admins from an "Admins" page (owner only).
    Stop using `ADMIN_PHONES` for promotion.
  - TOTP 2FA (authenticator app; `otplib`) required for admin, enrolled on first admin login, plus backup codes.
  - Admin session: 12h max, 1h idle. Re-enter the TOTP code for dangerous actions (refunds, bulk delete, exports, admin management).
  - Optional: an admin IP allowlist via Vercel firewall.

### P2.3 Admin audit log
- `AuditLog { id, actorId, action, entity, entityId, before Json?, after Json?, ip, at }`. Write it from every mutating function
  in `src/actions/admin.ts` (14 exported functions as of today) and from CSV exports (`src/app/admin/*/export/route.ts`): exports
  are a data-leak risk. Add a read-only admin page to view and filter it.
- `OrderEvent` stays as the customer-facing/order history. The audit log covers everything else.

### P2.4 OTP abuse protection ("SMS pumping")
- **Problem:** `src/lib/otp.ts` limits per **phone** only (5 sends / 15 min, 30s cooldown). An attacker can rotate numbers to
  burn the SMS budget.
- **Change:**
  - Add Upstash Redis (Vercel marketplace) and `@upstash/ratelimit`.
  - Limits: per IP (e.g. 10 sends/hour), per /24 or ASN if needed, and a global daily cap with an alert.
  - Cloudflare Turnstile on the login form after the first send, or always in production.
  - Accept only Indian mobile numbers (`+91[6-9]XXXXXXXXX`).
  - Also rate-limit `verifyOtp` per IP, on top of the existing per-code attempt limit.

### P2.5 Kill demo mode in production
- **Problem:** `OTP_DEV_MODE=true` shows codes on screen (`src/actions/auth.ts:28`, `src/lib/sms.ts:84`), and `ADMIN_DEMO_PIN`
  lets admins in with a fixed PIN (`src/lib/otp.ts`, `verifyOtp` `allowAdminPin`). Both are on in production today for the client demo.
- **Change:** at launch, remove the `ADMIN_DEMO_PIN` code path entirely. Add a startup guard (e.g. in `src/lib/env.ts`, validated with
  zod and imported by `db.ts`) that **throws** if `VERCEL_ENV === "production"` and (`OTP_DEV_MODE === "true"` or `ADMIN_DEMO_PIN`
  is set or `PAYMENT_PROVIDER === "dummy"` or `SMS_PROVIDER === "console"`). Add a `LAUNCHED=true` flag to enable the guard, so the
  demo keeps working until launch day.
- Validate all env vars in that one module (`AUTH_SECRET` length ≥ 32, etc.).

### P2.6 Audit every entry point
- Any Server Action can be called directly by anyone, without going through the UI. Go through every exported function in `src/actions/*`
  and every `route.ts`, and check that each one:
  1. calls `requireUser()`/`requireAdmin()` itself,
  2. checks **ownership** (e.g. `order.userId === user.id`, as `completePayment` does) for any id it receives,
  3. parses input with zod (types, lengths, ranges, quantity ≥ 1 and ≤ a sensible max),
  4. never takes prices or totals from the client (recompute on the server).
- Middleware stays a convenience redirect only (lesson of CVE-2025-29927). Write this rule into `architecture.md`.
- Output: a table in the session log listing each action and its checks, with any fixes made.

### P2.7 Security headers + CSP
- In `next.config.ts` `headers()`: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `Permissions-Policy`, `frame-ancestors 'none'`.
- CSP with nonces via middleware, allowing Razorpay checkout (`checkout.razorpay.com`, `api.razorpay.com`), the Blob image host,
  Google Fonts, and Turnstile. Start in `Report-Only` and tighten once it's clean.

### P2.8 Upload hardening
- Review `src/lib/uploads.ts` and the review-photo/product-image actions:
  - check the file's real type from its magic bytes (not the extension or the client MIME), allow only jpeg/png/webp,
  - enforce a size cap on the server,
  - strip EXIF (customer photos can contain GPS),
  - use random file names.
- Images are served from the Blob domain (a separate origin), which is good. Never serve user uploads from the app origin.
  Check the local `./uploads` dev path isn't reachable in production.
- Limit review photos per user per day.

### P2.9 Rate-limit other sensitive endpoints
- Using the same Upstash setup: place order, review submit, `/api/pincode/[pin]` (it proxies India Post, so abuse costs us),
  search, and admin exports.

---

## P3 · Ops (seeing problems before customers do)

### P3.1 Error tracking + logs + alerts
- Sentry (`@sentry/nextjs`) for server and client, with PII scrubbing (phone numbers, addresses).
- Structured JSON logs with a request id and order id on the payment paths. Never log OTPs, tokens or full phone numbers.
- Alerts (email/Slack/WhatsApp to the owner) for: webhook signature failures, `markOrderPaid` amount mismatch, reconciliation issues,
  OTP global cap hit, and 5xx spikes.

### P3.2 Tests
- Done (v0.18.0, D-073): `npm test` (unit), `npm run test:db` (real Postgres), `npm run test:e2e` (browser; `E2E_SERVER=prod` for a production build). Original brief below.
- Vitest unit tests: `order-state` transitions, stock reserve/release (with concurrent calls against a real Postgres via `prisma dev -n test`),
  `markOrderPaid` idempotency and amount check, Razorpay signature verification (known vectors), pricing/shipping totals, and `normalizePhone`.
- Playwright E2E (390×844): login (dev OTP) → add to cart → checkout with PIN autofill → pay (dummy/Razorpay test) → order PAID →
  admin sees it and ships it. Also: an expired reservation releases stock, a duplicate webhook is a no-op, and a non-admin is refused at `/admin`.
- Scripts: `npm test`, `npm run test:e2e`.

### P3.2b Upgrade to Next.js 16 (added 2026-12-12)
- **Why:** we're on Next 15.5.29, the last 15.x. Next 15 is in Maintenance LTS and gets security releases only
  **through 31 Jan 2027** (nextjs.org/support-policy; extended from 21 Oct 2026). After that, no patches, which breaks
  the plan's "patch advisories the same day" rule (D-046). Next 16 (released 21 Oct 2025, now 16.5.x) is Active LTS.
  It also fixes the production "Saving…" hang at its root (fixed in 16.3.0, D-072).
- **When:** before the real store launches, and in any case before 31 Jan 2027. Do it next, before P3.3, so CI is
  built on the new version.
- **Scope:** `next`, `eslint-config-next`, `react`/`react-dom` (and `@types/*`) to the 16.x line; follow the official
  v15→v16 upgrade guide and codemod (`npx @next/codemod@latest upgrade`). Known areas to check: middleware (Next 16
  renames it to `proxy.ts`; our CSP nonce and the cheap login redirect live there), async request APIs, `next.config.ts`
  options, Turbopack becoming the default bundler (Sentry's `withSentryConfig` options, `NEXT_DIST_DIR`), the
  `instrumentation-client.ts` hook, caching defaults, and `@sentry/nextjs` support for 16.
- **Verify:** `npm test`, `npm run test:db`, `npm run test:e2e` on dev **and** `E2E_SERVER=prod`; click through admin
  (2FA, refunds, reports) and a Razorpay test payment by hand; check the bundle size and CSP (no violations).
- **Then:** undo the D-072 workaround if wanted (root `loading.tsx`, skeletons for checkout/pay/login/admin) and keep
  the E2E admin test as the check.
- **Done 2026-12-12 (v0.19.0, D-074):** Next 16.5.1 + React 19.3.1; `middleware.ts` → `proxy.ts` (Node runtime; Sentry edge
  config removed); Turbopack builds; ESLint native flat config (React Compiler rules as warnings). All test layers pass,
  dev and production build; admin 2FA, reports, a Razorpay test payment and refund checked by hand. Hang confirmed fixed
  with a root `loading.tsx` restored; the D-072 layout kept for now. First-load JS +30 kB gz (framework).

### P3.3 CI + dependency hygiene
- GitHub Actions on every PR and on `main`: install, `prisma validate`, `tsc --noEmit`, lint, unit tests, `prisma migrate diff` check,
  E2E against a Neon branch or a service Postgres, and `npm audit --audit-level=high`.
  Ready-made since v0.18.0: `npm run test:db` with `TEST_DATABASE_URL` + `CI=true` (a Postgres service container gives the race
  tests real concurrency), and `E2E_SERVER=prod npm run test:e2e` with `E2E_DATABASE_URL`, `AUTH_SECRET` and
  `npx playwright install --with-deps chromium`.
- Dependabot (or Renovate) for npm, grouped weekly, with security updates immediately. Patch Next/React/Prisma security advisories the same day.
- Branch protection on `main` (CI must pass). Work moves to PRs, because pushing `main` deploys to production.
- **Done 2026-12-12 (v0.19.1, D-075), changed with the owner:** CI runs locally, not on GitHub runners: `npm run ci` (all
  checks incl. migration drift, integration, prod E2E), enforced by a pre-push hook on `main`; `npm run ci -- --pr <n>`
  checks a PR in a clean copy and marks it `local-ci` on GitHub. The Actions workflow exists but is manual-only. No branch
  protection (the owner merges every PR). Dependabot weekly/grouped + security updates. `npm audit` at 0 (vitest 4 +
  overrides). Prisma 7 (removes the overrides) is a future upgrade.

### P3.4 Staging
- A Vercel preview environment wired to a Neon **branch** database, with Razorpay test keys, `OTP_DEV_MODE=true` (allowed there only),
  and a `staging` branch or PR previews. Prod-only env vars are scoped to Production in Vercel.
- **Done 2026-12-12 (v0.20.0, D-076), changed with the owner:** today's QA project *is* staging (main → staging); the live
  store will be a separate Vercel + Neon project deploying the `production` branch, moved only by `npm run promote`
  (on main + local-ci green + staging deployed + fast-forward; same rule in the pre-push hook). `APP_ENV` marks each copy
  (banner + noindex off production; live Razorpay keys and LAUNCHED refused off production). Previews use a Neon branch
  `preview` copied from staging (`npm run preview-db`). **For the live project (week of 2026-12-14):** new Vercel project
  on the same repo with Production Branch = `production`, own Neon project **in `aws-ap-southeast-1` (Singapore) with the
  Vercel project's Function Region set to `sin1`** (same region, near India; D-079), `APP_ENV=production`, own AUTH_SECRET/CRON_SECRET/
  Blob store, Razorpay webhook to the live URL; live keys only at P5.5.

### P3.5 Uptime + health
- `/api/health` checks the DB with `SELECT 1`. An external uptime monitor (e.g. Better Stack) checks it plus the home and product pages.
- **Done 2026-12-12 (v0.20.1, D-077):** `src/app/api/health/route.ts` + `src/lib/health.ts` (5 s timeout, result shared 5 s, 200/503, no details). Unit tests `src/lib/health.test.ts`; E2E check in `e2e/access.spec.ts`. Monitor setup (Better Stack: health, home, product page; staging every 30 min because of Neon compute, live every 3 min) in `docs/context/monitoring-setup.md` §4. **Waiting on the owner:** create the monitors for staging now, for the live URL once it exists.

---

## P4 · Scale

### P4.1 Catalog caching
- **Problem:** `src/app/page.tsx:7` and `src/app/community/page.tsx:8` are `force-dynamic`, and all store routes are dynamic (D-045),
  so every visit hits Postgres. Under sale traffic, this is the first thing to fall over.
- **Change:** split user-specific parts (cart count, wishlist, login state) into small client/streamed pieces, and make the
  home/category/product pages cacheable: `unstable_cache`/`"use cache"` with tags (`product:<id>`, `catalog`) and
  `revalidateTag` from admin product actions and stock changes. Stock badges can be fetched fresh client-side or via a short cache.
  Keep `loading.tsx` skeletons (D-045).
- **Done 2026-12-12 (v0.21.0, D-078):** data cache, not page cache (the CSP nonce makes every page per-request, so the client/streamed split wasn't needed). `src/lib/storefront.ts` (`unstable_cache`, tags `catalog` + `reviews`, 60 s / 5 min / 1 h), `catalogChanged()`/`reviewsChanged()` from admin and review actions, `refresh()` instead of `revalidatePath("/", "layout")` in customer actions, product-page stock live. Tests: `cache-codec.test.ts`, `cache-guard.test.ts`, `e2e/catalog-cache.spec.ts`. Card stock badges and ratings may lag 60 s (orders still check stock atomically).

### P4.2 Database
- Use Neon's pooled URL for the app (already the `DATABASE_URL`/`DATABASE_URL_UNPOOLED` split) and check `connection_limit` for serverless.
  Consider Prisma Accelerate if connections run out.
- Review indexes against real queries (orders by user, reviews by product, search). Add `pg_trgm` or full-text search for search.
  Move to Typesense/Algolia only past ~50k products.
- Admin reports/dashboard: move to a read replica if they slow down the store.
- **Done 2026-12-12 (v0.21.1, D-079):** Prisma on `@prisma/adapter-pg` with one pool per instance + `attachDatabasePool`
  (Neon/Vercel's Fluid compute setup; pool 10, idle 5 s, connect 15 s, `lib/db-config.ts`). Nine foreign-key/sort indexes,
  checked with EXPLAIN ANALYZE at 5,000 products / 100,000 orders (30–40 ms table scans → under 0.2 ms). Search
  (0.4 ms at 5,000 products) and a read replica aren't needed yet; thresholds are in D-079. Live store: Neon Singapore + Vercel `sin1`.

### P4.3 Background jobs
- Inngest or Upstash QStash (both work on Vercel). Move these into jobs: SMS sends, order emails/WhatsApp, invoice PDFs, webhook
  processing (after the fast 200), reservation expiry (P0.2), reconciliation (P1.5), and image processing.
  Jobs retry with backoff and are idempotent.
- **Deferred 2026-12-12 by the owner (D-080):** nothing that exists needs a queue yet (login SMS must be instant, no order
  notifications, invoices are HTML pages, webhooks lean on Razorpay's 24 h retries, expiry has the `after()` sweep).
  Pick it up together with order SMS/WhatsApp (after P5.4). The team is on Vercel Hobby (non-commercial only, daily
  crons): the live store needs Pro anyway, and Pro allows per-minute crons.

### P4.4 Load test + flash-sale plan
- k6 against staging: browse at 500 rps, checkout at 50 rps. Watch DB connections and p95 latency.
- Flash sales: cache plus an optional waiting-room/queue in front of checkout (Vercel firewall rules or a simple token queue).
  Stock decrements stay atomic, as they are now.

---

## P5 · Launch

### P5.1 Compliance (India)
- DPDP Act 2023: privacy notice, consent at login and checkout, a way to request data export/deletion (account page), a
  breach-response contact, and a data-retention policy (OTP rows, sessions, logs).
- Pages: privacy policy, terms, shipping, and refund/cancellation policy (Razorpay requires these on the site for live approval).
  Business name, address and contact visible in the footer.
- **Done 2026-12-12 (v0.22.0, D-081):** five policy pages (`src/app/(legal)/`) fed by `src/data/business.ts`, footer
  on phones too, notice at login with the accepted version recorded, "Download my data" and "Delete my account"
  (orders kept 8 years for GST), one-year retention of login records, breach steps in `docs/context/compliance.md`.
  **Waiting on the owner:** legal name, address, contact, grievance officer, GSTIN; confirm the policy numbers; have
  the pages reviewed. The launch checklist lists what's missing.

### P5.2 GST invoices
- Sequential invoice numbers per financial year (separate from the order number; no gaps), seller GSTIN, HSN codes on products,
  tax breakdown (CGST/SGST vs IGST by ship-to state), and credit notes for refunds. Store a snapshot of tax on `OrderItem`
  (today it only snapshots name/price/image).
- **Done 2026-12-12 (v0.23.0, D-082):** invoice issued when the order ships (in the same transaction; no HSN/rate, no
  shipping), numbers `TBS/26-27/00001` from a locked counter per financial year, credit notes `CN/26-27/00001` per
  processed refund, CGST+SGST in Kerala / IGST elsewhere, HSN + rate on products and copied onto order items, frozen
  snapshot per document, customer + admin print pages, monthly GST register CSV, daily catch-up in the reconcile cron.
  **Waiting on the owner:** GSTIN, HSN codes and rates for every product, and the accountant's OK on the rules below
  (D-082). **Later:** B2B invoices (buyer's GSTIN at checkout), e-invoicing (IRN) if turnover ever passes ₹5 crore.

### P5.3 Backups
- Confirm Neon point-in-time restore retention on the paid plan. Do one **tested** restore into a branch and write down the steps.
  Vercel Blob images: decide on a backup (periodic copy) or accept the risk, and write that down.

### P5.4 Real SMS
- Follow `docs/context/msg91-dlt-setup.md`. Requires P2.4 to be live first.

### P5.5 Go-live checklist
- Razorpay live keys and live webhook registered; `PAYMENT_PROVIDER=razorpay`; one ₹1 real payment + refund done end to end.
- `LAUNCHED=true` (P2.5 guard active); demo PIN code removed; `OTP_DEV_MODE=false`; SMS live.
- Sample products and demo data removed from production; real catalog loaded; `AUTH_SECRET` rotated (this logs everyone out, which is fine).
- Admin accounts reviewed; 2FA enrolled for each admin.
- Alerts tested (trigger one of each). Status of every launch blocker in the tracker is ☑.
