# Architecture & file map

How The Bag Studio fits together, and why each piece is built the way it is.
Keep this current when structure changes (the save-memory skill does this).

## Big picture

```
Browser (mostly Server Components; client components only where interactive)
   │  page requests ─────────────► src/middleware.ts  (JWT check for /admin /account /orders /checkout /pay)
   │  form submits / buttons ────► src/actions/*.ts   (Server Actions = the whole "API")
   ▼
src/lib/*  (domain logic)  ──► Prisma ──► PostgreSQL (Neon)
                           ──► Vercel Blob (photos)      [local: ./uploads + /uploads/[file] route]
                           ──► SMS provider (Twilio/MSG91/console)
                           ──► Payment gateway (Razorpay, or the built-in test gateway)
```

There is no REST API. Pages read data directly via Prisma in Server Components; writes go through Server Actions, which call `revalidatePath` so pages refresh. The only route handlers are `/uploads/[file]` (serve local uploads) and `/placeholder/[kind]/[color]` (SVG product drawings for seed data).

## Auth (phone + OTP)
- `src/components/LoginForm.tsx` (client) — 3 steps: phone → OTP → name (new users only). OTP input uses `autocomplete="one-time-code"` + auto-submits at 6 digits so SMS autofill logs in with one tap.
- `src/actions/auth.ts` — `requestOtp` → `lib/otp.issueOtp` (rate limits) → `lib/sms.sendOtp`; returns `devCode` only when `OTP_DEV_MODE="true"` and never for admin phones in production. `verifyOtpAction` → creates user if new, promotes to ADMIN if phone is in `ADMIN_PHONES`, `startSession`, merges guest cart.
- `src/lib/otp.ts` — codes are SHA-256 hashed with AUTH_SECRET (never stored plain), 5-min TTL, 5 attempts, 30s resend cooldown, 5 sends / 15 min per phone. Issuing a new code invalidates older ones.
- `src/lib/session.ts` — edge-safe (used by middleware) JWT sign/verify with `jose`, HS256, 30 days, cookie `tbs_session` (httpOnly, lax).
- `src/lib/auth.ts` — server-only helpers: `getSession`, `getUser` (DB lookup — role is re-read from DB, the JWT role is only used by middleware for a fast redirect), `requireUser(next)`, `requireAdmin()`.
- **Demo mode (current live setting, D-017):** with `OTP_DEV_MODE="true"`, the OTP is returned to the browser and shown, except for admin phones in production. Those can enter `ADMIN_DEMO_PIN` instead: `verifyOtp(..., { allowAdminPin })` in `lib/otp.ts`, enabled from `actions/auth.ts` only when demo mode is on and the phone is in `ADMIN_PHONES`. It still requires a fresh OTP request and counts toward attempts.
- SMS providers live in `src/lib/sms.ts` (console / twilio / msg91 via `SMS_PROVIDER`). MSG91 setup is paused; see `docs/context/msg91-dlt-setup.md`.
- **Gotcha:** setting a cookie inside a server action re-renders the current page. `/login` must therefore NOT server-redirect logged-in users, or the name step gets skipped. `LoginForm` redirects only if the user was already logged in on arrival (`wasLoggedInOnArrival`).

## Catalog, search & filters
- `src/lib/catalog.ts` — `searchProducts(searchParams)`: parses URL params (`parseFilters`), builds a Prisma `where`. **Facets** (`getFacets`) are computed from the *base scope* (search + category only) so options don't disappear as you tick them — Amazon behaviour. Category filter includes child categories. Search splits into ≤5 terms, each must match name/description/brand/color/material/category (case-insensitive). `refreshRating(productId)` recomputes the cached `ratingAvg`/`ratingCount` on Product after any review change — product cards and rating filters read these cached columns, so always call it.
- `src/components/filters/useFilters.ts` — the single source of truth: reads/writes the URL, resets `page` on change, `router.push(..., {scroll:false})` in a transition.
- `FilterPanel` (shared desktop sidebar + mobile sheet content), `MobileFilterBar` (sticky Filters/Sort bar + bottom sheet), `ActiveFilters` (removable chips), `SortSelect`.
- `src/app/products/page.tsx` renders `FilterPanel` once and passes it both to the sidebar and the mobile sheet.

## Product page & reviews
- `src/app/products/[slug]/page.tsx` (redesigned in v0.5.0, D-035):
  - **Top:** `Gallery` (sticky on md+) and an info column in a `lg:` 7fr/5fr grid. The info column holds the price block ("You save", stock dot), `AddToCart` (renders its own fixed mobile purchase bar), a 3-up trust strip (free delivery above `FREE_SHIPPING_ABOVE`, 7-day returns, COD) and specs as 2-col tiles (category is omitted because it's in the breadcrumb).
  - **Reviews:** a summary card with star bars linking `?stars=N`; URL chips for `stars`, `photos=1` and `all=1` built by a local `href()` helper; review cards in 2 columns at xl, 6 shown unless `all`.
  - **Review layout:** on lg the summary and `ReviewForm` card sit in column 1 (rows 1 and 2) and the list spans column 2. On phones the form card has `order-last`.
  - **Related:** the same category, topped up to 4 from the parent category by `ratingCount`.
- `AddToCart` (client) — desktop buttons + fixed mobile purchase bar positioned above the bottom nav (`bottom: 4rem + safe-area`). The page adds `pb-20` on mobile so content isn't hidden behind it.
- `ReviewForm` (client) — star picker, photos (compressed in browser via `lib/compress-image.ts`, previews with object URLs revoked on change, hidden `<input name="photos">` kept in sync with a `DataTransfer`). One review per user per product (`@@unique([productId,userId])`); re-submitting updates it; new photos replace old ones. Takes `canReview`: non-buyers get a note instead of the form. Submit stays enabled; an `onSubmit` check asks for a star rating.
- `src/actions/reviews.ts` — validates (zod). Refuses non-buyers via `hasBought(userId, productId)` from `lib/catalog.ts` (a PAID/SHIPPED/DELIVERED order item, D-036) **before** uploading photos, then saves with `verified: true` and calls `refreshRating`. `hasBought` deliberately lives outside the `"use server"` file: every export of an actions file becomes a public endpoint. The product page calls it too, to decide `canReview`.
- `/community` — masonry grid of reviews that have photos.

## Cart, checkout, payment, orders
- `src/lib/cart.ts` — guests: JSON cookie `tbs_cart` `[{p,q}]`; logged in: `CartItem` table. `mergeGuestCart` on login. Max qty 10.
- `src/actions/orders.ts`:
  - `placeOrder` — validates address, re-checks stock, saves the address (one per user), creates Order with **price/name/image snapshots** in OrderItem (so later product edits don't change past orders), status `PENDING_PAYMENT`, then redirects to `gateway.createSession().redirectUrl`.
  - `placeOrder` first checks the page's one-time `checkoutKey` (v0.7.7, D-054: a repeat goes to the existing order; a cancelled/expired one gets a fresh key), then (v0.7.3) runs `expireStaleOrders()`, then creates the order **and takes its stock in one transaction** (`holdStock`; `stockReserved = true`, `reservedUntil = now + 15 min`). Sold out meanwhile → no order, error shown.
  - **Razorpay (v0.8.0, D-055):** `PAYMENT_PROVIDER=razorpay` → `RazorpayGateway` (`src/lib/razorpay.ts`, official `razorpay` SDK, keys from env). `/pay/[id]` renders `components/RazorpayCheckout.tsx` (loads `checkout.js`, opens Razorpay with the gateway order id + key id + prefill; `handler` → `confirmOnlinePayment`; `payment.failed` → `reportPaymentFailure`, Razorpay keeps its window open for a retry). `gateway.checkout()` decides which component renders. `ensureGatewayOrder` replaces an id made by another gateway (`ownsOrderId`). HMAC helpers live in `src/lib/signing.ts`.
  - **Refunds (v0.8.2, D-057):** row first (`ledger.requestRefund`, locked on the payment; partial allowed; automatic ones once per payment), then `refunds.sendRefund` outside any transaction (claim on `sentAt`; adopts an earlier gateway refund carrying our row id; failure → `error`, claim released, retryable). Callers: admin `refundPayment` / `retryRefundAction` / `markRefundPaidBack` (`components/admin/RefundControls.tsx`), admin cancel (`updateOrderStatus` → `sendPendingRefunds` after the tx; returns `warning` if a send failed), `markOrderPaid` refuse-and-refund. The webhook settles them. Refunds are not order statuses. Dashboard shows refunds needing a look.
  - **Webhook (v0.8.1, D-056):** `POST /api/webhooks/razorpay` (no auth but the signature; not in the middleware matcher) → `gateway.parseWebhook` → `recordPaymentEvent` (stored first; processed duplicates skipped) → `handlePaymentEvent` in `src/lib/payment-webhook.ts` (captured/order.paid → `markOrderPaid`, failed → `recordPaymentFailure`, refund.* → Refund row) → `finishPaymentEvent` (processedAt, or error + 500 so Razorpay retries). The checkout return and the webhook race harmlessly: `markOrderPaid` is idempotent per payment id.
  - **Payment flow (v0.7.6, D-053):** `placeOrder` → `/pay/[id]`, which calls `ensureGatewayOrder` (one gateway order per order, stored in `Order.gatewayOrderId`). The test checkout (`components/DummyGateway.tsx`) calls `testGatewayCharge` (the test gateway "taking the money", returns a signed result) then `confirmOnlinePayment(orderId, payload)` → `gateway.verifyReturn` (signature + `fetchPayment`) → `markOrderPaid` with the gateway's amount/method. Failure → `reportPaymentFailure` (PAYMENT_FAILED, keeps the hold; reason from the gateway). COD → `confirmCod`. All three check the order belongs to the user. Gateway interface in `src/lib/payments.ts` (createOrder / checkout / verifyReturn / parseWebhook / fetchPayment / refund; `PAYMENT_PROVIDER`).
  - **`markOrderPaid()` (`src/lib/mark-paid.ts`, v0.7.4, D-051) is the only way an unpaid/expired order becomes PAID** — payment page, COD, admin "Mark confirmed" (note required), and later the Razorpay return handler and webhook. A gateway payment must be for this order's `gatewayOrderId`; amount must equal the total; same reference again = no-op success; different payment on a paid order or a late payment for sold-out stock = "Refund it" line in the order history. One transaction: guarded PAID transition, `holdStock` (no-op if held), clear the **order owner's** cart. `transitionOrder` throws for unpaid → PAID without the `payment` argument only `markOrderPaid` passes. Cart is cleared only on success so a failed payment leaves the cart intact.
  - **Money ledger (v0.7.5, D-052), `src/lib/ledger.ts`:** `Payment` / `Refund` / `PaymentEvent` tables. `recordGatewayPayment` (idempotent by gateway payment id; called by `markOrderPaid` before anything else, so money is always on record), `requestRefund` (one pending refund per payment + history line), `syncLedgerForStatus` (admin DELIVERED: COD collected; CANCELLED: COD voided, captured payments refunded), `orderLedger` (totals for the admin order page's Payment box), `recordPaymentEvent` (webhook dedupe for P1.3). Ledger rows can't be deleted with their order (`onDelete: Restrict`).
  - `cancelOrder` (customer, unpaid only) releases the stock. `retryOrder` (customer, EXPIRED only) takes the stock again, moves back to PENDING_PAYMENT with a new hold and redirects to `/pay`; if short it redirects to `/orders/[id]?retry=soldout`.
  - **Stock holds (D-050):** `src/lib/stock.ts` `holdStock` / `releaseStock` (guarded flip of `Order.stockReserved`, then per-item decrement/increment; always inside the status-change transaction), `ORDER_HOLD_MINUTES`, `holdUntil()`, `OutOfStockError`. `src/lib/order-expiry.ts` `expireStaleOrders()` (overdue unpaid → EXPIRED + release; skips orders that changed meanwhile) and `sweepExpiredOrdersSoon()` (called from the root layout; runs via `after()` at most once a minute per instance). `/api/cron/expire-orders` is the daily Vercel Cron backstop (`vercel.json`), guarded by `CRON_SECRET` (timing-safe compare; unset = always 401).
- `AddToCart` "Buy now" adds to cart then goes straight to `/checkout` (login redirect handles guests).
- `/checkout` (D-037): `app/checkout/page.tsx` loads cart lines and the saved address, renders the order summary (with a free-delivery nudge) on the server, and passes it as `summary` to `CheckoutForm`.
  - `CheckoutForm` (client) is one `<form>` holding the Contact and Delivery address sections, a `<details>` summary (below lg), a sticky aside with the summary and the CTA (lg+), and a fixed mobile pay bar. Both CTAs submit the same form to `placeOrder`.
  - State defaults to Kerala.
  - **PIN autofill (D-038):** on 6 digits the form GETs `/api/pincode/[pin]` (`app/api/pincode/[pin]/route.ts` → `lib/pincode.ts` `lookupPincode`, which calls India Post's api.postalpincode.in with a 4s timeout and a 30-day cache, and maps state names onto `STATES`). It always sets the state, and sets the city only if empty or auto-filled (`autoCity`/`cityRef` refs; don't put ref writes inside `setState` updaters, because StrictMode runs them twice). Stale responses are dropped via the `latest` ref.
  - `lib/india.ts` holds `STATES` and `PincodeInfo` (shared client/server).
- `src/lib/payments.ts` — `PaymentGateway` interface, the stateless test gateway (`DummyGateway`, UI in `components/DummyGateway.tsx`) and `gateway` (picked by `PAYMENT_PROVIDER`). `src/lib/razorpay.ts` — `RazorpayGateway` (UI in `components/RazorpayCheckout.tsx`). Webhook route comes with P1.3.
- Order statuses: PENDING_PAYMENT → PAID → SHIPPED → DELIVERED; PAYMENT_FAILED; CANCELLED; EXPIRED (unpaid past its hold, v0.7.3). Stock follows `stockReserved`, not the status: cancelling or expiring returns whatever the order holds.
- **Order state machine (v0.7.2, D-049).** `lib/order-state.ts` (pure, client-safe) is the only place that decides which status moves are allowed and by whom (`customer` / `admin` / `system` = payment gateway or jobs): `canTransition`, `nextStatuses`, `transitionError` (owner-friendly refusal text). It also owns `ORDER_STATUSES`, `ORDER_STATUS_LABEL`, `REVENUE_STATUSES`, `UNPAID_STATUSES`; `lib/utils.ts` re-exports mutable copies for older imports (Prisma `in` rejects readonly arrays). `lib/order-transition.ts` `transitionOrder(client, { orderId, from, to, actor, data?, message? })` is the **only writer of `Order.status`**: it checks the rule, does a guarded `updateMany where { id, status: from }`, throws `OrderTransitionError` if the order changed meanwhile, and logs the `OrderEvent`. Call it inside the same `$transaction` as any stock change, so a lost race rolls the stock back (verified against Postgres: two concurrent "mark paid" calls → one wins, stock taken once). `system` can never move an order backwards after payment (late/duplicate webhooks); the admin may step back one step (SHIPPED → PAID, DELIVERED → SHIPPED) to fix a mis-click. Unit tests: `src/lib/order-state.test.ts` (`npm test`, Vitest) cover every from × to × actor. New statuses (REFUND_PENDING, REFUNDED in P1.4) are added by the plan items that produce them; add them to `ORDER_STATUSES`, `RULES`, the label map, `StatusBadge`, the order filters and both `STEP_OF`/`STEPS` maps.

## Admin (`/admin`)
- Guarded twice: middleware (JWT role) and `app/admin/layout.tsx` → `requireAdmin()` (DB role); every admin action also calls `requireAdmin()`.
- `actions/admin.ts` — `saveProduct` (create/update, unique slug, upload new images, remove ticked images; prices entered in ₹ and stored in paise; MRP is clamped to ≥ price), `deleteProduct` (archives instead of deleting if it has orders), categories CRUD (can't delete a non-empty category), `updateOrderStatus`, review hide/delete (both call `refreshRating`).
- **Admin shell (v0.5.0):** `app/admin/layout.tsx` renders `AdminSidebar` (fixed navy sidebar on desktop, drawer with a top bar on mobile; badges for orders to ship and out-of-stock products; log out). The shop `Header`/`Footer`/`BottomNav` are wrapped in `components/StoreOnly.tsx`, which returns null on `/admin*`, so the admin has no shop chrome. Print CSS hides `.admin-nav`.
- **Admin table kit** (`components/admin/table/`):
  - `ui.tsx` (server-safe): `PageHeader`, `TableCard`, `Table` (horizontal scroll), `EmptyRow`, `Pill`, `StatCard`.
  - `filters.tsx` (client; everything is URL-driven through `useFilters`, which resets `page`): `SearchFilter` (debounced `q`), `SelectFilter`, `DateRangeFilter` (`from`/`to` plus presets), `TabFilter` (tabs with counts), `SortTh` (`sort`/`dir`), `Pagination` (`page`, `size` = 25/50/100), `Toolbar`, `ClearFilters`.
  - `selection.tsx`: `SelectionProvider` (ticked ids, cleared when the URL changes), `SelectAll`, `RowCheck`, `BulkBar`.
  - Page-specific bulk bars live in `components/admin/bulk.tsx`, because closures can't cross from server to client. They call `bulkOrderStatus` (each order goes through `updateOrderStatus` rules), `bulkProducts` (show/hide/feature/unfeature/delete; products with orders are archived), `bulkReviews`.
  - Table styling is `.admin-table` in globals.css.
- `lib/admin-data.ts` `listParams(sp, sorts, fallback)` parses page/size/sort/dir against a whitelist. Products and customers are sorted and paginated in memory, which allows sorting by units sold or spend (fine at catalog and customer scale). Orders and reviews paginate in SQL.
- `lib/admin-customers.ts` `customerRows()` is shared by the customers page and `/admin/customers/export`.
- Dashboard (`app/admin/page.tsx`): `?range=7d|30d|90d` and `?chart=revenue|orders`. Uses `components/admin/charts.tsx`: `OrderFunnel` (funnel in the data blue with the last stage green, plus dropped counts with status dots; colour rules D-039), `RankList` (top-N rows with rank badge, value and share of total, no bars, D-040), `Panel`. `RevenueChart` takes `metric` and `height`.
- Printing: `/admin/orders/[id]/invoice` and `/admin/orders/print?ids=` both render `InvoiceSheet` (`break-after-page`).
- **Order management (v0.4.0):**
  - `/admin/orders`: URL-driven filters `q` (order no. / name / phone digits), `status`, `from`/`to` (YYYY-MM-DD, IST), and `page` (25 per page). Status chips show counts from `groupBy`, ignoring the status filter. `lib/admin-data.ts` `orderWhere()` is the single filter builder shared with `/admin/orders/export` (a CSV route handler with a UTF-8 BOM for Excel and a formula-injection guard).
  - `/admin/orders/[id]` (layout per D-032):
    - **Sticky bar:** number, status pill, `OrderStatusSelect`, Call, WhatsApp, Invoice.
    - **Progress tracker:** Placed → Paid/Confirmed (COD) → Shipped (courier + AWB) → Delivered. Times come from the latest `OrderEvent` with that status; a cancelled order shows a single line. `STEP_OF` maps status to step.
    - **Left:** an items table (stock is red when ≤5) and totals, then `ShippingForm` (courier + tracking; "Save & ship" moves PAID → SHIPPED) and `AdminNoteForm` (`Order.adminNote`, admin-only), side by side at xl.
    - **Right:** one card with Customer (orders, plus lifetime spend via `aggregate`), Deliver to and Payment ("Collect ₹X" for COD); below it, History as a timeline.
    - `/admin/orders/[id]/invoice` is a print page; `@media print` in globals.css hides the site header, footer, bottom nav and `.admin-nav`.
  - `updateOrderStatus(id, status, paidNote?)`: confirming an unpaid/expired order goes to `markOrderPaid` (source `admin`, note required; the UI asks with `prompt(PAID_NOTE_PROMPT)`, also for bulk "Mark confirmed"). Other rules come from the state machine (`canTransition(..., "admin")`): CANCELLED is final, paid can't go back to unpaid, unpaid orders must be confirmed before shipped/delivered. Moving to a paid status calls `holdStock` (no-op if the order already holds stock; fails if short); cancelling calls `releaseStock` and logs "Stock returned" if anything came back. Returns `{ error }`, which the select shows in an alert. `OrderStatusSelect` lists only the current status plus `nextStatuses(status, "admin")`, and is disabled when there are none.
  - `OrderEvent` rows are written by `lib/order-events.ts` `logOrderEvent()` from `actions/orders.ts` (placed, paid, failed, customer cancel) and `actions/admin.ts` (status, tracking). Orders placed before v0.4.0 have no history.
  - `/admin/reports?period=today|7d|30d|month|90d|365d`: revenue = sum of `total` for orders in `REVENUE_STATUSES`, bucketed by IST day (by month for periods longer than 92 days). Aggregation runs in JS over the period's orders, which is fine for MVP volumes; move it to SQL `GROUP BY` if orders reach tens of thousands. `RevenueChart` is a server component with CSS-only hover tooltips, plus a table view; the best day is gold with a caption. The four breakdown panels (products, categories, payments, cities) use `RankList` (D-040): shares of item sales for products/categories, of revenue for payments/cities.
  - `/admin/customers` (+ `[id]`): spend and order counts are computed from paid orders in JS (capped at 500 users).
  - `/admin/customers/[id]` (layout per D-032):
    - **Sticky bar:** initials avatar, segment pill (Repeat buyer / Buyer / No orders yet), Call, WhatsApp.
    - **KPIs:** 4, each with context (usual payment method, "N days ago", cancellations or average days between orders).
    - **Left:** `SpendChart` (local: 12 monthly IST bars, hover label, `<details>` table), then an orders table. Its items cell uses `w-full max-w-0` so long names truncate instead of pushing Total out of view.
    - **Right:** address, "What they buy" (top 5 by spend from paid orders), "In their cart now" with a WhatsApp reminder (only when the cart has items), and reviews.
    - Hover labels use `hidden group-hover:block`. With `opacity-0` they still take up layout space and caused sideways scrolling on phones.
  - `StockInput`: inline stock editing on the products list and the dashboard; saves with `updateStock` on blur or Enter.
  - Day boundaries use IST: `istDayStart` / `istYmd` in `lib/admin-data.ts`. Admin dates are formatted with `timeZone: "Asia/Kolkata"`, because Vercel runs in UTC.
- `ProductForm` (v0.5.0 layout): a sticky action bar (back, title, status, View in store, Cancel, Save; "Unsaved changes" via form `onChange` plus a `beforeunload` guard), then a two-column grid (`lg:` 1fr / 340px). Left: Details (name, category, brand, description), Photos (cover and new badges, max 8; clicking one opens `ImageViewer`, a portal modal with a blurred navy backdrop, prev/next, a thumbnail strip, ←/→/Esc, and Remove; any click that isn't on a button or img closes it), Shop filters. Right: Store preview (live from controlled name/price/mrp/stock state), Visibility switches (written to hidden `active`/`featured` inputs), Price & stock with a discount hint, and Sales stats (edit page only; computed in `app/admin/products/[id]/page.tsx` from paid order items). Attribute inputs use `<datalist>` suggestions from existing values (`lib/admin-data.ts`) so colours/materials stay consistent — the filters group on exact strings.

## Images
- `src/lib/uploads.ts` — `saveImages(files)`: Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise `./uploads` (gitignored) served by `app/uploads/[file]/route.ts` (filename regex blocks path traversal).
- `src/lib/compress-image.ts` (browser) — resizes to 1600px / JPEG 0.82 before upload. Needed because Vercel rejects bodies > 4.5 MB; `next.config.ts` sets server action `bodySizeLimit: "4mb"`.
- Seed data uses `/placeholder/[kind]/[color]` SVGs (no external image hosts).
- Images use plain `<img>` (not `next/image`) to avoid remote-pattern config for Blob URLs; fine for MVP.

## Demo data (local only)
`prisma/demo-data.ts` (`npm run db:demo`, `-- --clean`) — about 12 months of synthetic customers, orders (with events, couriers, notes) and verified reviews, then `refreshRating`. Refuses non-localhost `DATABASE_URL`. Tags: phone prefix `+9170000`, order prefix `TBS-D`. Seeded RNG, so runs are repeatable. Volume curve and loyalty weights are at the top of the file. See D-034.

## Data model (prisma/schema.prisma)
User, OtpCode, Category (self-relation parent/children, 2 levels used), Product (+ cached ratingAvg/ratingCount, filter attributes color/material/capacity/brand), ProductImage, Review (+ReviewPhoto), CartItem, Address (one per user in practice), Order (+ shipping address snapshot, courier/trackingNumber/adminNote), OrderItem (snapshots), OrderEvent (order history).
`DATABASE_URL` = pooled (runtime), `DATABASE_URL_UNPOOLED` = direct (migrations).
Local dev DB is `prisma dev` (PGlite-based); its URLs need `&pgbouncer=true&connection_limit=1` or Prisma hits "prepared statement already exists".
- The long-running `thebagstudio` prisma-dev DB can get into a state where `migrate dev` / `migrate deploy` fail with "prepared statement s0 already exists", and the running dev server returns 500 with "prepared statement … does not exist" (code 26000). Restarting `npm run dev` (and if needed `prisma dev`) clears it. On a fresh prisma-dev DB, `migrate deploy` works when `DATABASE_URL_UNPOOLED` has no `pgbouncer` / `connection_limit` params.
- **Scratch copies:** a scratch copy that symlinks `node_modules` loads the *project's* `.env` through the generated Prisma client, so `tsx` scripts (seed included) hit the main dev DB unless `DATABASE_URL` is exported in the shell. Always export it explicitly in scratch copies.

## UI system (brand: TBS yellow + charcoal, since v0.7.0; D-042)
- **Palette** in `src/app/globals.css` `@theme`, from the client's TBS logo (D-042). Token names are kept from the v0.3.0 navy theme: `navy` #222224 charcoal (+ `navy-deep`, `navy-soft`; `brand` is an alias), `accent` logo yellow #ffe300 (+ `accent-dark` hover; always with charcoal text), `gold-light` (yellow text on charcoal), `gold-ink` #6b5c00 (yellow-family text on white, 6.6:1), `star` #e8a800 (rating stars), `ink` #1c1c1e, `cream` #f5f5f4 (page bg), `sand`, `line`, `muted` #626166, `success`, `data` (chart blue, D-039). The focus ring is #a08a00.
- **Rule:** gold = the single primary action per screen (`btn-accent`: Buy now, Checkout, Get OTP, Pay). Navy = brand surfaces/links/secondary (`btn-primary`). Don't introduce other CTA colours.
- **Fonts:** Montserrat for headings (`--font-display`, applied to h1–h3 in globals.css, letter-spacing -0.01em) and Poppins 400–700 for everything else (`--font-sans`), both via next/font in `app/layout.tsx` (D-042, replaces the Inter-only setup of D-031). Defined via `@theme inline` because next/font vars live on `<body>`.
- **Utilities** (`@utility`): `btn`, `btn-primary`, `btn-accent`, `btn-outline`, `input` (h-12, 16px font → no iOS zoom), `label`, `card`, `chip`, `stepper-btn` (40px +/- buttons, used by `AddToCart` and `CartQty`). `.hero-fade` masks the hero photo's edges into the navy panel.
- **Brand assets** (`public/brand/`, v0.7.0, D-042): `tbs-logo.webp` (client logo cropped from `docs/brand/tbs-logo-source.png` without the tagline: transparent, yellow, 855×230), `hero-bags.webp` (banner bags photo, navy wall recoloured to charcoal), `icon-192/512.png`. App icons: `src/app/icon.png`, `apple-icon.png`, `favicon.ico` (yellow "TBS" on charcoal #222224). **The logo only works on charcoal**: yellow on white is 1.3:1.
- **Layout:**
  - `Header` (server): charcoal bar with `Logo` + `SearchBar` on desktop (white field, yellow search button) / `MobileSearchToggle` + collapsible `MobileSearchRow` on phones (shared state via `MobileSearchProvider`; the field stays mounted at 0 height so the tap can `focus()` it synchronously, the only way iOS opens the keyboard; D-043); below it `CategoryStrip` (client, pills sized like Material filter chips: 32px visible + `::before` extending the tap area to 48px, D-044; highlights current `?category=`; returns null on `/cart`, `/checkout`, `/login`, `/pay` so the purchase flow has no browse links; wrapper uses `empty:hidden`). Sticky on desktop only — on mobile the header scrolls away so the filter bar can be sticky at top-0.
  - `BottomNav` (mobile): yellow bar marks the active tab; the tapped tab turns active immediately (optimistic `tapped` state, D-045); hidden on `/admin`, `/pay`, `/checkout`.
  - **Loading skeletons** (D-045): `loading.tsx` in `app/` (home, and the fallback), `products/`, `products/[slug]/`, `cart/`, `account/`, `orders/`, `community/`, built with `Sk`/`CardSk` from `components/Skeleton.tsx`. They exist so dynamic routes have a prefetchable shell (instant tap feedback). Keep one for every new store route.
  - `Footer` (desktop): navy, logo, links incl. /community (Community moved out of the header strip) and /releases.
  - `CheckoutSteps` (`step` 1|2|3): shown on `/cart`, `/checkout`, and inside `DummyGateway` on `/pay`.
  - `ProductCard`: white bordered card; gold "NN% OFF" badge on the image when discount ≥ 5% (then `Price showOff={false}` to avoid showing it twice); "Only N left" under the price; out-of-stock overlay.
  - Mobile sticky action bars (product page `AddToCart`, cart) sit at `bottom: 4rem + safe-area` above the bottom nav.
- Home (`src/app/page.tsx`): hero = charcoal gradient panel + `hero-bags.webp` (wall recoloured to charcoal), then Shop by category (the 3-box trust strip under the hero was removed in v0.6.1; the same promises remain on product pages and checkout); copy "Kerala's leading bag retailer / Bags for every journey."

## Deployment (Vercel)
- Project `thebagstudio-mvp` (team `sector-7`), Git integration on `main`. Every push to `main` deploys to production at https://thebagstudio-mvp.vercel.app.
- Build: the `vercel-build` script runs `prisma generate && prisma migrate deploy && next build`, so migrations apply on each deploy.
- Local folder is linked (`.vercel/`, gitignored). `vercel link` also wrote `.env.local` (OIDC + Blob token), which overrides `.env`, so local uploads currently go to the production Blob store.
- **Production env vars (all marked Sensitive, can't be pulled back):**
  - `DATABASE_URL` (Neon pooled) and `DATABASE_URL_UNPOOLED` (same host without `-pooler`)
  - `AUTH_SECRET` (prod-only value)
  - `ADMIN_PHONES`
  - `OTP_DEV_MODE=true` and `SMS_PROVIDER=console` (demo mode)
  - `ADMIN_DEMO_PIN`
  - `MSG91_API_KEY` (kept for later)
  - `BLOB_READ_WRITE_TOKEN` (store `thebagstudio-photos`; set for all environments)
- Preview environment has no DB vars yet, so preview builds would fail.
- Set env from the CLI: `printf '%s' "$VALUE" | npx vercel env add NAME production --force`. Strip quotes from `.env` values first.
- Neon is managed outside Vercel. Its pooled URL is in local `.env` as `NEON_DATABASE_URL`. To migrate prod by hand: `DATABASE_URL=<pooled> DATABASE_URL_UNPOOLED=<direct> npx prisma migrate deploy`.
- Seeding: `prisma/seed.ts` wipes catalog, orders and reviews (keeps users), so only use it on an empty store. `SEED_REVIEWS=false` loads the catalog without sample reviewers or reviews; production was seeded this way on 2026-12-09 (21 demo products).

## Shared UI controls (`src/components/ui/`, D-041)
- `popover.tsx`: `usePopover` (open state, outside-click/Esc, viewport-aware fixed positioning, flip-up), `PopoverPanel` (portal to body), `triggerClass` (sm h-8 / md h-10 filter / lg h-12 = `.input`).
- `Select.tsx`: replaces native selects. Used by `SelectFilter` and `Pagination` (admin tables), `SortSelect` (store), `OrderStatusSelect`, `CategoryForm`, `ProductForm` (grouped and searchable) and `CheckoutForm` (State: searchable, works with autofill).
- `DatePicker.tsx`: `Calendar`, `DatePicker`, `DateRangePicker`, `rangePresets`, `rangeLabel`, `addDays`, `formatDay`. `DateRangeFilter` (admin orders) wraps `DateRangePicker` with `max = today`.
