# 2026-12-10 · P2.6 Audit every entry point (v0.13.1)

## Asked
- Commit + push P2.5 (`cd55f80`, QA deployed v0.13.0), start P2.6: every Server Action and route validates its input and checks who is calling.

## Changed (D-064)
- `lib/validate.ts` (+ test): `parseArgs(schema, value, what)` throws `InvalidInput` for arguments the UI never sends (a direct call or tampered request), plus `zId` (≤64), `zIds` (1–200), `zNote` (≤500). User-facing form errors stay `safeParse` + `{ error }`.
- Cart: quantity is a whole number 1–10 (`MAX_QTY`), `updateCartQty` 0–10; the guest cart cookie is filtered on read (bad lines dropped).
- `setProductFlag` took any field name and wrote it to the product (**mass-assignment: an admin call could set `price` or `stock` through it**); now only `isFeatured` / `isNew` / `isActive`.
- `bulkProducts` / `bulkReviews` ops limited to their enums; `bulkOrderStatus` checks the status is a real one; `setReviewHidden` needs a boolean.
- Max lengths and ranges on product, category, address, review and admin-note inputs (price ≤ ₹10,00,000, stock ≤ 1,00,000).
- `placeholder/[kind]/[color]`: `kind` looked up with `Object.hasOwn` (`__proto__` etc. no longer reach the prototype).
- Architecture rule written: middleware is a convenience redirect only (CVE-2025-29927).

## Audit table

Auth: who may call. Own: ids received are checked against the caller. Input: zod/explicit parsing. Money: amounts never taken from the client.

| Entry point | Auth | Ownership | Input | Money / notes | Fix made |
|---|---|---|---|---|---|
| `auth.requestOtp` | public (rate limits, Turnstile, daily cap) | n/a | phone string ≤20, normalised; token string | — | type checks |
| `auth.verifyOtpAction` | public (per-IP verify limit, 5 tries/code) | n/a | phone, code | — | type checks |
| `auth.saveName` | `requireUser` | own row | name ≤60 | — | type check |
| `auth.logout` / `logoutEverywhere` | session | own sessions | none | — | — |
| `cart.addToCart` / `updateCartQty` | guest or user | own cart (cookie / userId) | `zId`, int 1–10 / 0–10 | price read from DB at checkout | **added** |
| `orders.placeOrder` | `requireUser` | own cart, own address | address schema | prices + totals recomputed from DB; stock held in tx | max lengths |
| `orders.confirmOnlinePayment` | `requireUser` | `order.userId === user.id`; gateway signature | `zId` | amount from gateway, checked by `markOrderPaid` | `zId` |
| `orders.reportPaymentFailure` | `requireUser` | own order; failure bound to its gateway order id | `zId` | — | `zId` |
| `orders.confirmCod` / `cancelOrder` / `retryOrder` | `requireUser` | own order; state machine (customer actor) | `zId` | — | `zId` |
| `reviews.submitReview` | `getUser` | must have bought the product; one review per user | zod, productId ≤64, photos via `saveImages` (type/size) | — | max length |
| `test-gateway.testGatewayCharge` | `requireUser`, test gateway only | own order | `zId`, method/outcome enums | test money only | `zId` |
| `admin.saveProduct` / `saveCategory` | `requireAdmin` | n/a | zod, lengths, ranges | price ≤ ₹10L | ranges + id |
| `admin.deleteProduct` / `deleteCategory` / `deleteReview` | `requireAdmin` + step-up (product, review) | n/a | `zId` | — | `zId` |
| `admin.updateOrderStatus` / `bulkOrderStatus` | `requireAdmin`; step-up when cancelling refunds money | n/a | `zId`/`zIds`, `isOrderStatus` | refunds computed from Payment rows | status check |
| `admin.updateShipping` / `saveAdminNote` | `requireAdmin` | n/a | zod, `zNote` | — | `zNote` |
| `admin.updateStock` | `requireAdmin` | n/a | int 0–100,000 | — | range |
| `admin.setProductFlag` | `requireAdmin` | n/a | field enum, boolean | — | **mass-assignment fixed** |
| `admin.bulkProducts` / `bulkReviews` | `requireAdmin` + step-up for delete | n/a | `zIds`, op enum | — | op enum |
| `admin.setReviewHidden` | `requireAdmin` | n/a | `zId`, boolean | — | boolean |
| `admin.refundPayment` / `retryRefundAction` | `requireAdmin` + step-up | n/a | `zId`, refund schema | amount ≤ what's left (locked row) | `zId` |
| `admin.markRefundPaidBack` / `resolvePaymentIssue` | `requireAdmin` | n/a | `zId`, `zNote` | — | `zNote` |
| `admin.runPaymentCheck` | `requireAdmin` | n/a | none | — | — |
| `admin-auth.finishEnrolment` / `verifyAdminCode` | session + `adminGate` | own account | code 6–20 chars, `next` must start `/admin` | — | — |
| `admin-auth.confirmStepUp` / `ensureStepUp` / `newBackupCodes` | `requireAdmin` (+ step-up for new codes) | own account | code schema | — | — |
| `admin-auth.addAdmin` / `changeAdminRole` / `resetAdminAuthenticator` | `requireOwner` + step-up; can't change self | n/a | phone/name/role lengths, role enum, `zId` | — | `parseArgs` |
| `GET /admin/orders/export`, `/admin/customers/export` | `requireAdmin` + step-up (403) | n/a | URL filters through the same `orderWhere`/customer query as the list; `ids` capped at 1,000 | — | — |
| `GET /api/cron/expire-orders`, `/api/cron/reconcile` | `isCronRequest` (CRON_SECRET bearer) | n/a | none | — | — |
| `POST /api/webhooks/razorpay` | HMAC of raw body | event bound to our order/payment ids | gateway parse | amount checked by `markOrderPaid` | — |
| `GET /api/pincode/[pin]` | public | n/a | 6-digit regex | — | (rate limit is P2.9) |
| `GET /uploads/[file]` | public (product/review photos) | n/a | filename regex (no path traversal) | — | — |
| `GET /placeholder/[kind]/[color]` | public | n/a | kind lookup, colour regex | — | `Object.hasOwn` |

Pages: every `/admin/*` page calls `requireAdmin()`/`requireOwner()` itself (P2.2); customer pages (`/account`, `/orders/[id]`, `/pay/[id]`, `/checkout`) look up by `userId` too.

## Verified
- tsc, lint, 198 unit tests (incl. `validate.test.ts`).
- Live at 390×844: login as a new customer → add to cart → quantity 2 → checkout → order placed (redirected to `/pay`). Test user + order removed afterwards, held stock given back, rate-limit rows cleared.

## Next
- P2.7 security headers + CSP (allow `challenges.cloudflare.com` for Turnstile, Razorpay, Blob host).
