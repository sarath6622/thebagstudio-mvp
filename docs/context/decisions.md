# Decision log

Each entry: what we chose, why, and what we gave up. Newest at the bottom. Reference as D-xxx in code reviews and session logs.

**D-001 · Next.js App Router + Server Actions, no separate API** (2026-12-08)
One codebase, fewest moving parts for an MVP; Server Components read via Prisma directly. Trade-off: a future native mobile app would need API routes added.

**D-002 · Phone + OTP only, our own OTP table (not Firebase/Twilio Verify)** (2026-12-08)
User's top requirement is frictionless login. Owning OTP generation keeps the SMS provider swappable (Twilio, MSG91) and lets dev mode show codes. Codes hashed, rate-limited per phone. Trade-off: per-IP rate limiting still TODO.

**D-003 · JWT session cookie (jose), role re-checked from DB** (2026-12-08)
Middleware needs an edge-safe check without DB; real authorisation re-reads the user from DB so a demoted admin loses access immediately on server actions.

**D-004 · Prices in integer paise** (2026-12-08)
Avoids float rounding. Admin enters rupees; converted in `saveProduct`.

**D-005 · Strings instead of Prisma enums for status/role** (2026-12-08)
Started on SQLite (enums unsupported at the time). Kept after moving to Postgres to avoid a migration; candidates for enums later.

**D-006 · URL-driven filters with facets from base scope** (2026-12-08)
Shareable/back-button friendly; facet counts don't collapse as you select (Amazon pattern).

**D-007 · Guest cart in a cookie, merged on login** (2026-12-08)
Lets people shop before logging in (UX requirement). Cookie holds only ids+qty.

**D-008 · Order item snapshots; stock decremented only on payment success** (2026-12-08)
Past orders stay accurate after product edits; unpaid orders don't hold stock. Trade-off: two buyers can both reach payment for the last unit — the conditional decrement makes the second payment fail cleanly.

**D-009 · Payment behind a `PaymentGateway` interface with a Dummy implementation** (2026-12-08)
User asked for dummy payments now, real later. Razorpay is the intended next gateway.

**D-010 · Generated SVG placeholders for seed images** (2026-12-08)
No dependency on external image hosts; works offline.

**D-011 · Login page must not server-redirect logged-in users** (2026-12-08)
Setting the session cookie in a server action re-renders /login; a redirect there skipped the name step for new users (bug found in E2E). LoginForm handles the "already logged in" redirect client-side, only on arrival.

**D-012 · PostgreSQL on Neon + Vercel Blob for production** (2026-12-09)
Vercel's filesystem is ephemeral/read-only, so SQLite files and disk uploads can't work there. User chose Neon + Blob. Local dev uses `prisma dev` (local Prisma Postgres) since Docker isn't normally running; uploads fall back to disk without a Blob token.

**D-013 · Real SMS via Twilio or MSG91, selected by SMS_PROVIDER** (2026-12-09)
User chose real SMS over on-screen OTP for the live site (on-screen OTP on a public URL would let anyone log in as admin). Implemented both over plain HTTP (no SDKs). MSG91 is cheaper/simpler for India DLT; Twilio easier to start with. `OTP_DEV_MODE` now defaults OFF; admin codes never shown in production.

**D-014 · Compress images in the browser before upload** (2026-12-09)
Vercel function bodies are capped at 4.5 MB and phone photos are 3–8 MB. Resize to 1600px JPEG client-side instead of direct-to-Blob client uploads — simpler and also speeds up mobile uploads. Server action limit raised to 4 MB.

**D-015 · Release notes as typed data rendered at /releases** (2026-12-09)
User wants a page listing added/changed/fixed/removed per version. `src/data/releases.ts` is the source of truth; `package.json` version must match.

**D-016 · Project memory in the repo (CLAUDE.md + docs/context) and a `save-memory` skill** (2026-12-09)
User wants fresh sessions to know why every file exists. Repo docs travel with the code and git history. Skill is named `save-memory` because `/memory` is a built-in Claude Code command.

**D-017 · Real SMS on hold; live site runs demo mode with a private admin PIN** (2026-12-09)
Partly supersedes D-013. The user needs a client demo before paying for SMS and DLT registration. Production uses `OTP_DEV_MODE=true` and `SMS_PROVIDER=console`, so shoppers see their code on screen. Admin codes are still never shown in production, because otherwise any visitor could open /admin. Instead, admin numbers may enter `ADMIN_DEMO_PIN`. It's accepted only in demo mode, only for admin phones, only after an OTP request, and it counts toward the attempt limit (`src/lib/otp.ts` `allowAdminPin`). Trade-off: a static secret is weaker than an OTP, so remove it when real SMS goes live. Rejected: on-screen OTP for everyone (admin takeover), and reading admin codes from Vercel logs (clumsy in a live demo).

**D-018 · Vercel env managed via CLI; Neon connected manually, not via the Storage integration** (2026-12-09)
The user created Neon themselves and put the pooled URL in `.env` as `NEON_DATABASE_URL`. Vercel `DATABASE_URL` is that pooled URL; `DATABASE_URL_UNPOOLED` is the same host without `-pooler`. Production gets a separate `AUTH_SECRET` from local. The Blob store was created with `vercel blob create-store`. Vars are Production-only (except Blob), so preview deploys are not set up yet.

**D-019 · MSG91 key variable named `MSG91_API_KEY`** (2026-12-09)
Matches the name the user chose; `MSG91_AUTH_KEY` is still accepted as a fallback.

**D-020 · Live site seeded with the sample catalog, without reviews** (2026-12-09)
The client demo needs a browsable store, and adding 21 products by hand wasn't practical. Production was seeded with `SEED_REVIEWS=false` (`prisma/seed.ts`), so there are no made-up reviewers or reviews that visitors could mistake for real customer feedback. Placeholder SVG images are used. Replace them with the client's real catalog after approval. Note that re-running the seed wipes products, orders and reviews.

**D-021 · Brand look taken from the client's store banner: navy + gold, Montserrat** (2026-12-09)
The user supplied the TBS banner and asked to use its colours and logo. Palette was sampled from the image and contrast-checked; Fraunces (serif) was replaced by Montserrat because the logo is a wide geometric sans. The old rust/amber palette was dropped. Token names (`brand`, `accent`, `cream`…) were kept and remapped so existing classes kept working.

**D-022 · Logo cut from the banner JPEG, not redrawn** (2026-12-09)
The user asked to crop and upscale the logo from the banner. Background keyed out by red-channel distance from a blurred navy estimate, then 4× premultiplied Lanczos upscale with edge tightening; exported as WebP (35 KB). Trade-off: slightly soft and only clean on navy. Rejected: redrawing it as SVG (fidelity risk to a client mark). Replace with the client's vector logo when available.

**D-023 · Gold is the only primary-action colour** (2026-12-09)
One obvious next step per screen for mobile shoppers: `btn-accent` (gold) for Buy now / Checkout / Get OTP / Pay; "Add to cart" became a navy outline secondary. Rationale: thumb-scanning users follow the brightest button.

**D-024 · Distraction-free purchase flow** (2026-12-09)
Category pills are hidden on cart/checkout/login/pay and the bottom nav on checkout/pay; a Cart → Address → Payment stepper was added; "Buy now" skips the cart and goes to `/checkout`. State defaults to Kerala because the store's customers are mostly in Kerala.

**D-025 · Order history as an event table, not status timestamps** (2026-12-09)
The user asked for a full admin order-management system. `OrderEvent` (status?, message, actor) records every status change, tracking update and payment outcome, so the admin order page shows who did what and when. Rejected: `shippedAt`/`deliveredAt` columns (they don't capture repeated or failed attempts, or tracking changes). Orders placed before this release have no history.

**D-026 · Order status rules enforced on the server** (2026-12-09)
Cancelled is final, and a paid order can't go back to unpaid (cancel instead). Unpaid → paid by an admin takes stock; paid → cancelled returns it. Reason: the old free-form status select could put stock out of sync (cancel, then reopen, then cancel again would return stock twice).

**D-027 · Revenue = orders in Confirmed / Shipped / Delivered, by order date, in IST** (2026-12-09)
COD orders count when confirmed, not when cash is collected; the reports page separately shows COD still to be collected (confirmed or shipped, not yet delivered). Cancelled and unpaid orders are excluded and shown as separate figures. Day boundaries use Asia/Kolkata because the server runs in UTC. Reports aggregate in JS, which is fine at MVP volume; move to SQL when orders grow.

**D-028 · No chart library** (2026-12-09)
The revenue chart is a single-series navy bar chart built from divs with CSS hover tooltips and a table fallback, so the admin needs no new dependency or client JS. Breakdown lists use thin single-hue bars.

**D-029 · Admin is its own app shell with tables, not the store layout with cards** (2026-12-09)
The user found the card-list admin hard to use: the store's category pills showed in the admin, there was no sidebar, and lists were hard to scan and filter. Now: a sidebar shell, shop chrome hidden through a client `StoreOnly` wrapper (rejected moving all store pages into a route group, which is a large file move for the same result), and tables with sortable headers, URL-driven filters, pagination and bulk actions on every list. The admin is designed desktop-first (owners manage the shop at a computer); on phones the tables scroll sideways and the sidebar becomes a drawer. This is the one place that departs from the store's mobile-first rule.

**D-030 · Bulk actions reuse the single-item rules** (2026-12-09)
`bulkOrderStatus` loops through `updateOrderStatus`, so stock and status rules (D-026) can't be bypassed in bulk; skipped orders are reported back. Bulk delete of products archives the ones that have orders, like the single delete.

**D-031 · One font: Inter for headings too** (2026-12-09)
The user found the Montserrat headings "childish / flashy". Headings now use Inter (bold, letter-spacing -0.025em), the same as the body, which reads as neutral and professional (the look of Stripe- or Shopify-style products). Supersedes the font part of D-021; the navy and gold palette stays. Rejected: a second display face, which adds weight and personality the user doesn't want. The logo image keeps its own lettering.

**D-032 · Admin detail pages use the "sticky bar + two columns" layout** (2026-12-09)
The user rejected stacked single-column detail pages ("blank space going to waste"; desktop is the admin's main screen). Product editor, order detail and customer detail now share one pattern:
- **Sticky action bar:** `sticky top-14 md:top-0 -mx-4 md:-mx-8 -mt-5 md:-mt-8`, holding back, title, status pill and all actions.
- **Body:** `lg:grid-cols-[minmax(0,1fr)_360px]` (400px at 2xl). The work goes on the left (items, forms, order table); people, money and history go on the right.

Phones fall back to one column and hide secondary table columns.
Trade-off: the page's actions live in the bar, so they must stay few. New admin detail pages should follow this pattern.

**D-033 · Hide "% vs previous" when the earlier period is too small** (2026-12-09)
With a near-empty earlier window, the 12-month report showed "+236027%". The dashboard KPIs and reports now show the change only when `previous * 20 >= current` (the previous value is at least 5% of the current one); otherwise they show "No earlier data". Trade-off: a genuinely huge jump from a tiny base isn't shown as a percentage.

**D-034 · Synthetic demo data is local-only and tagged** (2026-12-09)
The user wanted to see the dashboards and reports with realistic numbers. `prisma/demo-data.ts` (`npm run db:demo`) builds about 12 months of sales with a fixed seed, so every run gives the same data:
- **Pattern:** growth over the year; Onam, Diwali and December peaks; busier weekends and evenings; 600 customers.
- **Repeat buyers:** about 37% of buyers. The first attempt had 97% repeat buyers; the customer pool was widened and loyalty weights lowered to fix it.

Safety:
- It refuses any `DATABASE_URL` that isn't localhost, so it can never touch Neon production.
- Demo rows are tagged (`+9170000…` phones, `TBS-D…` order numbers), so `--clean` removes exactly them.
- It doesn't touch stock.

Rejected: seeding production with fake orders. It would pollute real revenue figures.

**D-035 · Product page: reviews as filterable cards, 6 shown by default** (2026-12-09)
On the shop's product page, the long single-column review list made the page about 4,600px tall on desktop. The new layout:
- **Summary card:** the average plus clickable star bars.
- **Filter chips:** All, each star rating and With photos. They are URL-driven, like the other store filters.
- **Review list:** cards in 2 columns at xl; only `REVIEWS_SHOWN = 6` appear until `?all=1`.

On phones the order is summary, reviews, then "Review this product", because shoppers read before they write. "You may also like" is topped up to 4 from the parent category (by `ratingCount`) so the row is never half empty.

**D-036 · Only buyers can review a product** (2026-12-09)
The client wants reviews to be credible and spam-free. `submitReview` refuses anyone without a PAID/SHIPPED/DELIVERED order containing the product (`hasBought` in `lib/catalog.ts`). The product page shows non-buyers a note instead of the form. Every stored review is therefore `verified: true`. The column is kept for older rows and admin display.
Rejected: letting anyone review and only badging buyers ("Verified purchase"), which was the previous behaviour.
Trade-offs:
- Pending-payment and COD-before-confirmation orders can't review yet.
- A brand-new shop gets reviews slowly.
- Old non-buyer reviews stay until hidden or deleted in admin.

**D-037 · Checkout: summary owns the CTA on desktop, fixed pay bar on phones** (2026-12-09)
The old `/checkout` was one wide card of full-width inputs with the button at the bottom. Now:
- **Desktop (lg+):** two columns. The form is split into Contact and Delivery address sections, and the right column is a sticky summary containing the gold "Continue to payment" button.
- **Below lg:** the summary collapses to a `<details>` row at the top, and a fixed bottom bar shows the total and the CTA. The bottom nav is already hidden on /checkout.
- Both buttons sit inside the same `<form>`, so there is a single submit path. The summary JSX is rendered on the server and passed in as a prop (the client component renders it twice: details and aside).
Also added: a free-delivery nudge and Reassurance badges (secure payment, COD, 7-day returns). These are claims the product page already makes.

**D-038 · PIN code autofill via India Post, through our own cached route** (2026-12-09)
`/api/pincode/[pin]` → `lib/pincode.ts` → `api.postalpincode.in` (free, no key, no CORS for GET). It is proxied rather than called from the browser so that:
- Results are cached by Next/Vercel for 30 days.
- The 4s timeout and state-name mapping live in one place.
- The client only ever gets `{city, state}`.
Behaviour:
- The state is always set from the PIN.
- The city is filled only if empty or previously auto-filled, so a city the customer typed is never overwritten.
- Failure is silent apart from a hint; checkout never depends on it.
Trade-offs: a third-party dependency with no SLA, and India Post's "city" is the district name (Ernakulam, not Kochi). Rejected: bundling a PIN database, which is large and goes stale.

**D-039 · Admin colour: every colour has one meaning** (2026-12-09)
The all-navy dashboard read as flat, but a hue per series/KPI read as amateur. Rule set (tokens in `globals.css`):
- **Data blue (`--color-data`, #2f6bd8)** for every magnitude: revenue/orders bars, bar lists, funnel stages. Length carries the comparison, so rows never get their own hues.
- **Gold (`accent-dark`)** marks one highlight per chart (best day), always named in a caption, never colour-alone.
- **Green / amber / red** only for status meaning: deltas (up/down), delivered, follow-up (awaiting payment), problems (failed payment, out of stock). Attention cards stay white; only the icon chip + hairline border take the tone, and only when the count is non-zero (zero → green check).
- **Navy** stays the brand chrome (sidebar, selected toggles), not a data colour.
Rejected: a categorical palette per category/payment method (5+ hues on one screen, no meaning gained).

**D-040 · Dashboard top-5 panels are ranked lists, not bars** (2026-12-09)
Three side-by-side panels of identical blue bars looked repetitive and heavy. `RankList` shows a rank badge (only #1 gold, per D-039), the name with a muted sub-line (sold/orders), and the value with its share of the total. Shares: products and categories are of item sales (excluding delivery); payment methods are of revenue (order totals). Payment methods drop the rank badge: it's a split of a whole, not a competition. Reports uses the same `RankList` for its four panels (top cities share = of revenue); changed in v0.6.1 at the user's request.

**D-041 · Custom Select and date pickers everywhere; no native `<select>` or `<input type="date">`** (2026-12-09)
Native controls looked different on every OS and browser, and couldn't be searched or styled. The shared components are in `src/components/ui/`:
- `Select`: listbox popover. Search turns on automatically past 8 options (`searchable` forces it). Supports groups, hints, disabled options and keyboard nav. In forms, give `name` (and `required`): a hidden proxy input posts the value, takes the browser's required-field bubble (the trigger turns red), and accepts autofill whose text matches an option's value or label. That is how `address-level1` still fills the State at checkout.
- `DatePicker` (single) and `DateRangePicker` (presets + calendar; two clicks pick a range, with a hover preview). Dates are `YYYY-MM-DD` strings with UTC-only math. Pass `today` from the server (IST) so server and client agree. `rangePresets(today)` and `rangeLabel()` are exported for reuse.
- `usePopover` / `PopoverPanel`: the panel is portalled to `<body>` with fixed position, so `overflow-hidden` cards and tables can't clip it. It flips above the trigger when there's more room there, closes on outside click or Esc, and returns focus to the trigger.
Rule: any new dropdown or date field uses these components. Trade-off: more code to own than a library (no Radix or react-day-picker dependency), but it's small and on-brand.

**D-042 · Rebrand to the client's TBS logo: yellow + charcoal, Montserrat + Poppins** (2026-12-10)
Client brief: heading font Montserrat; sub-heading font Montserrat / "Brittney" / Poppins (the user chose Poppins); colour theme from the logo. This supersedes the navy + gold palette (D-021) and the Inter-only fonts (D-031).
- **Logo:** `docs/brand/tbs-logo-source.png` is the client's file: 1024×1536, transparent, yellow #FFE300. Read it with its alpha channel; flattened to RGB, the hidden pixels show as a fake yellow glow. `public/brand/tbs-logo.webp` is the cropped wordmark without the tagline (the user asked to drop "The leading bag retail network in Kerala"). Icons are the "TBS" letters on charcoal.
- **Palette:** token names kept from the navy theme so ~250 usages didn't change. `navy*`/`brand*` are now charcoal (#222224). `accent` is the logo yellow #FFE300 (CTA, always with charcoal text, 12:1). `gold-ink` #6b5c00 is for yellow-family text on white. `star` #e8a800 is for rating stars, because logo yellow on white is 1.3:1. The focus ring is dark yellow #a08a00, visible on both white and charcoal.
- **Hero photo:** the banner's navy wall was recoloured to charcoal (only dark blue pixels; the blue bags kept their colour).
- **Fonts:** next/font Montserrat (`--font-display`, applied to h1–h3 globally) and Poppins 400–700 (`--font-sans`).
Rejected: "Brittney" (probably Brittany Signature, a paid script font: needs a licence and file). The data-viz blue (D-039) is unchanged: it has a meaning, not a brand role.

**D-043 · Phone search: a magnifier that opens a row under the logo** (2026-12-09)
To shorten the phone header, the always-visible search row became a magnifier icon. Version 1 grew the field across the logo row with a Cancel button; the user rejected it because the logo got hidden. Final version: the logo row stays as it is, and the icon toggles a collapsible row underneath (a `grid-rows` 0fr→1fr transition) with a small ✕ inside the field. It closes on submit, ✕, a second tap of the icon, Esc, and route change. The field is always mounted, so `focus()` runs inside the tap handler: iOS ignores programmatic focus outside a user gesture. Files: `MobileSearchProvider` / `MobileSearchToggle` / `MobileSearchRow` in `src/components/SearchBar.tsx`, wired in `Header.tsx`.

**D-044 · Category pills follow Material filter-chip size** (2026-12-09)
The user felt the pills were too big (36px tall, 14px text). They are now 32px with 13px text and 8px gaps (Material filter chip; shopping apps use about 30–32px). A `::before` extends each pill's tap area to the 48px strip height (Material asks for 48dp, Apple for 44pt), so they look smaller but are easier to hit. File: `src/components/CategoryStrip.tsx`.

**D-045 · Instant navigation feedback: route loading.tsx + an optimistic tab bar** (2026-12-10)
Symptom: on phones, tapping the bottom nav (mostly when logged in) gave no feedback until the next page arrived. Cause: the root layout reads the session cookie and the cart, so every store route is dynamic. Next.js only prefetches a dynamic route down to its nearest `loading.tsx`, and there were none, so each tap waited a full server render (Vercel function + Neon). Fix:
- `loading.tsx` skeletons for `/` (root; also the fallback for routes without their own), `/products`, `/products/[slug]`, `/cart`, `/account`, `/orders` and `/community`, built from `Sk`/`CardSk` in `src/components/Skeleton.tsx`. These shells are prefetched, so a tap swaps to them at once.
- `BottomNav` marks the tapped tab active immediately (`tapped` state, reset on pathname change) and scales the icon on press.
Measured on a production build (`next start`, 400 ms emulated latency, signed-in customer): before, about 800 ms of nothing per tap; after, tab plus skeleton in 15–70 ms, and the page in about 450 ms (the prefetched shell also saves a round trip).
Gotchas:
- `npm run dev` never prefetches, so it can't show this improvement; measure on a production build in a scratch copy.
- Entering `/admin` from the store briefly shows the root (home-shaped) skeleton, because the admin layout is a new segment under the root boundary. That's acceptable for an admin-only path; a `(store)` route group would scope it if it ever matters.

**D-046 · Stay on Next.js; never rely on middleware alone for auth** (2026-12-10)
Asked whether to leave Next.js for plain React because of past CVEs. No: plain React still needs a server for auth, orders and payments, and hand-writing that adds risk. The two big CVEs were CVE-2025-29927 (crafted header skips middleware; we'd have been safe anyway because pages, layouts and actions check auth themselves) and CVE-2025-55182 "React2Shell" (RCE in React Server Components, a React bug; fixed in Next 15.5.7+). We're on `next@15.5.29`. Defence: patch fast (Dependabot, same-day for security advisories, plan P3.3), keep auth checks in every page/layout/action/route, and treat middleware as a convenience redirect only.

**D-047 · Modular monolith, not microservices** (2026-12-10)
One Next.js app with modules separated by folder (`src/lib/<module>`), scaling on Vercel (serverless) + Neon Postgres + caching + background jobs. Microservices solve a large-team problem we don't have and would make the system harder for one or two people to debug. Split a module out only when it proves it needs to.

**D-048 · Payment gateway: Razorpay, after the order/payment foundation** (2026-12-10)
The client has a Razorpay account. Build the foundation first (`docs/context/production-readiness-plan.md` P0: state machine, stock reserved at order time, single `markOrderPaid`, payment event and ledger tables, new gateway interface, idempotent place order), then integrate Razorpay in test mode (P1), and switch to live keys only at launch (P5.5). Integrating first would mean writing it twice against the dummy-shaped `PaymentGateway`, and the current flow trusts the browser's "success".

**D-049 · Order state machine; `transitionOrder` is the only writer of `Order.status`** (2026-12-10, v0.7.2, plan P0.1)
Status rules were scattered across `updateOrderStatus`, `completePayment`, `cancelOrder` and `updateShipping`, and every write was an unconditional update, so a late payment result or a double tap could overwrite a newer status (e.g. pull a shipped order back to paid) and two concurrent confirmations could both take stock. Now `src/lib/order-state.ts` holds one table of `from → to → actors`, and `src/lib/order-transition.ts` `transitionOrder()` applies it with a guarded `updateMany where { id, status: from }` that throws if the order changed meanwhile (rolling back the surrounding transaction).
Choices:
- Actors: `customer`, `admin`, `system` (payment gateway/jobs). `system` can never move an order backwards after payment; this is what will make Razorpay webhooks safe to replay.
- Admin keeps one-step undo (SHIPPED → PAID, DELIVERED → SHIPPED) and may cancel after delivery (until the refund flow, P1.4), because the old UI allowed these and shops mis-click.
- New: an unpaid order can't jump straight to Shipped/Delivered; confirm it first (stock is taken at that step).
- No PACKED status yet (ask the client). EXPIRED / REFUND_PENDING / REFUNDED arrive with P0.2 / P1.4.
- Status stays a plain string column (no Prisma enum migration); the TypeScript `OrderStatus` union plus `isOrderStatus()` guard it.
- Tests use Vitest (`npm test`), the runner chosen for plan P3.2.

**D-050 · Stock is held when an order is placed; unpaid orders expire after 15 minutes** (2026-12-10, v0.7.3, plan P0.2)
Before: stock was taken only after payment, so with a real gateway a customer could pay for an item that had just sold out (and we'd owe a refund). Now:
- `placeOrder` creates the order and takes its stock in one transaction (`holdStock`), with `reservedUntil = now + 15 min` (`ORDER_HOLD_MINUTES` in `src/lib/stock.ts`). If anything sold out meanwhile, no order is created and checkout shows "just sold out".
- `Order.stockReserved` says whether an order currently holds stock. `holdStock` / `releaseStock` flip it with a guarded update first, so stock is taken and returned at most once per order whatever path runs (customer, admin, payment, expiry job, concurrently). Why a flag rather than deriving from status: orders placed before v0.7.3 are unpaid but hold nothing, and an expired order that gets paid late must take stock again. The migration sets it true for PAID/SHIPPED/DELIVERED (they took stock at payment).
- New status `EXPIRED` (system only, from PENDING_PAYMENT/PAYMENT_FAILED). `expireStaleOrders()` in `src/lib/order-expiry.ts` moves overdue orders to EXPIRED and releases their stock. From EXPIRED: the customer can "Try again" (`retryOrder`: takes stock again, back to PENDING_PAYMENT, new hold; if short → `?retry=soldout`), a late payment may still land (system → PAID, takes stock again), and the admin may confirm or cancel.
- A failed payment keeps the original hold (no extension); a payment landing just after expiry is handled by the EXPIRED → PAID path.
- When expiry runs: (1) at the start of every `placeOrder`, so stock is checked after expired holds are back; (2) after any page render via `after()` in the root layout, at most once a minute per server instance (`sweepExpiredOrdersSoon`), so items shown as sold out come back even with no orders being placed; (3) a daily Vercel Cron backstop (`vercel.json` → `/api/cron/expire-orders`, needs `CRON_SECRET`). Daily because Vercel Hobby rejects deploys with more frequent crons; move to every 5 min on Pro, or to the job queue in plan P4.3.
- Admin status changes use the same helpers: moving to a paid status holds stock if the order holds none (old/expired orders); cancelling releases what it holds and logs "Stock returned".
- Known gap, deliberately left for P1.4: if a real payment arrives for an expired order whose stock is gone, `completePayment` currently fails the confirmation; with Razorpay that must become an automatic refund. Marked TODO(P1.4) in `src/actions/orders.ts`.
- The cart isn't cleared when an order is placed (only when it's paid), so a customer can place a second order from the same cart while the first is pending; both hold stock until paid/expired. Duplicate submits are P0.6.

**D-051 · `markOrderPaid()` is the only way an unpaid order becomes paid** (2026-12-10, v0.7.4, plan P0.3)
`src/lib/mark-paid.ts` `markOrderPaid({ orderId, amount, source: "gateway" | "cod" | "admin", method?, reference?, note? })` returns `{ ok: true, alreadyPaid }` or `{ ok: false, reason, message }`. It:
- refuses if the amount (paise) isn't exactly the order total, and logs that on the order (not paid);
- treats the same `reference` arriving again as success with no changes (also when two arrive at once: the loser of the guarded write re-reads and sees its own reference); a *different* payment for an already-paid order is logged as "Refund it";
- in one transaction: guarded transition to PAID (clears `reservedUntil`), `holdStock` (no-op if already held), and clears those items from the **order owner's** cart (works without a session, i.e. from a webhook);
- if the stock is gone (late payment on an expired order), returns `out_of_stock` and, for gateway payments, logs "… sold out. Refund it." (automatic refund is P1.4);
- runs its own transaction and `revalidatePath`.
Enforcement: `transitionOrder` throws ("Use markOrderPaid()…") for unpaid/expired → PAID unless given the `payment` argument, which only `markOrderPaid` passes. The admin's one-step undo (SHIPPED → PAID) is not a payment and still uses `transitionOrder` directly. After the change, `grep 'to: "PAID"'` finds only `mark-paid.ts`.
Admin confirmations (`updateOrderStatus(id, "PAID", paidNote)`, also via bulk "Mark confirmed") need a note (≤200 chars), asked with `prompt()` (`PAID_NOTE_PROMPT` in `OrderStatusSelect.tsx`); it's stored as "Marked as paid by the shop: <note>". The bulk bar treats a `null` result from an action as "user backed out" (nothing shown or cleared).
Not yet: the `Payment` ledger row (P0.4 adds it inside `markOrderPaid`); until then `Order.paymentRef` is what recognises a repeated payment. The dummy gateway reports no amount, so `completePayment` passes the order total (TODO(P0.5)). Alerts are `console.error` + an order-history line until Sentry (P3.1).

**D-052 · Money ledger: Payment, Refund and PaymentEvent tables** (2026-12-10, v0.7.5, plan P0.4)
Migration `20261210170000_payment_ledger`. Helpers in `src/lib/ledger.ts`.
- `Payment` (one row per payment that reached us, or COD money due): `provider` dummy | razorpay | cod | manual; `providerPaymentId` unique (idempotency key for gateway payments; null for COD/manual); `providerOrderId` unique (set by P1.1); `amount` paise; `status` captured | pending (COD to collect) | voided (COD cancelled before collection); `note` + `createdBy` for manual confirmations.
- `Refund` (money going back): `status` pending | processed | failed; at most one per payment (always the full amount for now); `createdBy` "system" or the admin's id. P1.4 sends pending refunds to the gateway.
- `PaymentEvent` (raw provider events, unique `(provider, eventId)`): `recordPaymentEvent()` returns null for a re-delivered event. Used by the webhook (P1.3).
- **Money first:** `markOrderPaid` writes the gateway Payment (`recordGatewayPayment`, outside the order transaction, idempotent by payment id) before checking the order. If the order can't take it (already paid by another payment, wrong amount, cancelled/not payable, sold out), the payment gets a pending refund via `requestRefund` and a "Refund ₹x to the customer: <reason>" history line, logged once per payment. This replaces P0.3's plain "Refund it" lines. Two different payments landing at once: one confirms, the loser re-reads the order and refunds itself.
- COD/manual Payment rows are written inside `markOrderPaid`'s transaction. `syncLedgerForStatus` (inside the admin status transaction): DELIVERED → COD pending becomes captured; CANCELLED → COD pending becomes voided, captured payments get a pending refund. Undoing Delivered does not un-collect COD (the cash was handed over).
- Rows are never deleted: `onDelete: Restrict` on Payment → Order and Refund → Payment, so an order with money records can't be deleted. `db:seed` and `db:demo --clean` delete refunds/payments first; `db:demo` now creates ledger rows (shop-cancelled online orders get a processed refund).
- Backfill: one Payment per PAID/SHIPPED/DELIVERED order (id `backfill_<orderId>`; cod pending unless delivered; no method = manual; `providerPaymentId` = old `paymentRef`). Paid-then-cancelled orders aren't backfilled (whether money went back wasn't recorded).
- `orderLedger(orderId)` → received, toCollect, refunded, refundPending, net; shown on the admin order page (Payment box: each payment with its refunds, amber "Refund to send" = action needed, and "Kept after refunds").
- `Order.paymentMethod` / `paymentRef` stay as display copies (admin tables, CSV, filters).
- Not recorded yet: failed payment attempts (the dummy gateway has no ids for them; Razorpay does, P1). The order history still records them.
- Dev gotcha: after `prisma generate` adds models, restart `npm run dev`; the cached Prisma client otherwise has no `db.payment` ("Cannot read properties of undefined (reading 'create')").

**D-053 · Gateway interface shaped after Razorpay; only a gateway-signed return can confirm a payment** (2026-12-10, v0.7.6, plan P0.5 + P0.7)
`src/lib/payments.ts` `PaymentGateway`: `createOrder` → gateway order id; `checkout` → browser params; `verifyReturn({ providerOrderId, providerPaymentId, signature })` checks the HMAC signature **and** fetches the payment from the gateway, so amount/method/status never come from the browser; `parseWebhook(rawBody, headers)`; `fetchPayment`; `refund`. Selected by `PAYMENT_PROVIDER` (dummy default; razorpay throws until P1.1).
- `Order.gatewayOrderId` (unique; migration `20261210190000_gateway_order_id`) holds the one gateway order per order, created when `/pay` first opens (`ensureGatewayOrder` in `src/lib/gateway-order.ts`, race-safe). `Payment.providerOrderId` lost its unique (several attempts can share a gateway order) and is now written. `markOrderPaid` refuses a gateway payment whose `providerOrderId` isn't the order's `gatewayOrderId`, so a valid payment for order A can't be replayed onto order B.
- The test gateway (`DummyGateway`) is stateless: its order and payment ids are HMAC-signed tokens (secret derived from `AUTH_SECRET`) carrying amount, method and status, so `fetchPayment` works on any instance and nothing can be edited. `charge()` plays Razorpay taking the money (server action `testGatewayCharge` in `src/actions/test-gateway.ts`, refused unless the dummy is active) and returns a Razorpay-style signed result. Ids are long (`dorder_…`, `dpay_…`); that's fine for a test gateway.
- Customer actions (`src/actions/orders.ts`) replace `completePayment(orderId, method, outcome)`: `confirmOnlinePayment(orderId, payload)` (zod → `verifyReturn` → captured only → `markOrderPaid` with the gateway's amount), `reportPaymentFailure(orderId, { providerPaymentId })` (only ever moves to PAYMENT_FAILED; reason taken from the gateway's failed payment, else "Payment not completed"), `confirmCod(orderId)`. `placeOrder` now just redirects to `/pay/[id]`.
- This also completes plan P0.7 (the browser no longer decides success).
- Vitest now has `vitest.config.ts` (`@/` alias, `server-only` stubbed by `src/test/server-only-stub.ts`) so server modules can be unit-tested.

**D-054 · One order per checkout page (checkout key)** (2026-12-10, v0.7.7, plan P0.6)
The checkout page renders a `randomUUID()` into a hidden `checkoutKey` field; `placeOrder` stores it on `Order.checkoutKey` (unique; migration `20261210200000_checkout_key`). A submit whose key was already used (`resumeCheckout`) goes to that order: `/pay` if unpaid, the order page if paid. If that order was cancelled or expired, the action returns an error plus a fresh key (`CheckoutState.checkoutKey`, which the form's hidden input switches to), so the next tap makes a new order instead of reopening a dead one. Two submits at the same moment: the unique index rejects the second (P2002, the whole transaction including the stock hold rolls back) and it follows the first. A key belonging to another user is refused. Pages without a key (cached from before v0.7.7) still work, unprotected. The button was already disabled while pending.
Known, left as is: "Buy now" adds to the cart, and the cart is only cleared when an order is paid, so a customer who abandons an unpaid order and taps "Buy now" again gets quantity 2. Worth revisiting with cart UX (not a safety issue: stock is held correctly).

**D-055 · Razorpay Checkout behind the gateway interface** (2026-12-10, v0.8.0, plan P1.1 + P1.2)
`RazorpayGateway` (`src/lib/razorpay.ts`) implements the D-053 interface with the official `razorpay` SDK; `PAYMENT_PROVIDER=razorpay` turns it on, and it refuses to start without `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`. Standard Checkout (`checkout.js`, Razorpay's own window) rather than a custom card form: no card data ever touches our servers (keeps us out of PCI scope), and UPI intent / saved methods come for free. Only the key id goes to the browser. The return is verified on the server (HMAC with the key secret, then the payment is fetched from Razorpay, so amount/status/method come from Razorpay), then `markOrderPaid`. Razorpay keeps its window open after a failure so the customer can retry; we record each failure (`reportPaymentFailure`, deduplicated by payment id) without closing it. The page offers "Pay online" (all Razorpay methods) or COD, instead of listing methods ourselves, since Razorpay shows the methods. Gateway order ids are per gateway (`ownsOrderId`): an order still holding a test-gateway id gets a fresh Razorpay order, which matters on the day production switches over. Auto-capture must be on in the Razorpay account: only `captured` counts as paid. Not chosen: plain `fetch` to the REST API (fewer dependencies, but the plan picked the official SDK; its audit is clean) and IP whitelisting (Vercel has no fixed outbound IP; the secret + signatures are the protection).

**D-056 · Razorpay webhook: store first, retry what crashed** (2026-12-10, v0.8.1, plan P1.3)
`POST /api/webhooks/razorpay` is the backstop that confirms a payment when the customer never returns from checkout. Its only auth is the HMAC of the raw body with `RAZORPAY_WEBHOOK_SECRET` (separate from the key secret). Every event is stored in `PaymentEvent` before acting (unique on provider + `X-Razorpay-Event-Id`). A redelivery is skipped only if the stored event was processed; if processing threw, the error is saved, we answer 500, and Razorpay's redelivery processes it again. That is safe because all handlers are idempotent (`markOrderPaid` per payment id; failures only move unpaid orders; refund updates only move pending rows). Business refusals (wrong amount, paid twice, cancelled order) are answered 200: the money is on record with a pending refund, and retrying wouldn't change the answer. The webhook body's payment is trusted without fetching it again from Razorpay, because the body is signed. Processing runs inline (a few queries, well under Razorpay's 5 s timeout); it moves to the job queue when P4.3 exists. The route returns 404 unless Razorpay is the active gateway. `recordPaymentFailure` was pulled out of the checkout action so both paths write the same history line.

**D-057 · Refunds: rows, not order statuses; send once, retry safely** (2026-12-10, v0.8.2, plan P1.4)
The plan sketched REFUND_PENDING / REFUNDED order statuses; not done. An order can be refunded in part (a returned item, a damaged strap) and still be delivered, so fulfilment (order status) and money (Refund rows) stay separate. Refund state is shown where it matters: the admin Payment box, the customer's order page, and a dashboard alert listing refunds that failed, weren't sent, or are cash to pay back.
How a refund happens: (1) `requestRefund` writes a pending row, locking the payment row so concurrent refunds can't exceed what was paid; automatic refunds (cancel, wrong amount, paid twice, sold out) cover what's left and happen at most once per payment; the shop's Refund button takes any part. (2) `sendRefund` runs after the transaction: a guarded claim (`sentAt`) means one request sends a row; before sending it asks the gateway for the payment's refunds and adopts one carrying our row id (Razorpay refund notes), so a lost answer + retry can't refund twice. A failed send stores the error and releases the claim (retry button). (3) The webhook settles it (`refund.processed` / `refund.failed`), matching by refund id or our id in the notes. Normal speed (5–7 working days, no fee). Cash on delivery and hand-confirmed payments can't go through a gateway: the shop pays back itself and records it. Test-gateway payments are always refundable (no real money). Cancelling a paid order refunds it straight away; the confirmation says so.

**D-058 · Daily payment check against Razorpay** (2026-12-10, v0.8.3, plan P1.5)
Webhooks can be missed (outage, wrong secret, as happened on QA on day one), so once a day `reconcilePayments` lists the gateway's payments of the last 48 hours and compares them with our Payment rows. The per-payment decision is a pure function (`decide`, unit-tested): captured and unknown to us but for one of our orders → recorded through `markOrderPaid` (the same path as the webhook, so it's idempotent and refuses-and-refunds the same way), kept as a resolved `PaymentIssue` for the record; captured for an order we don't have, authorized but not captured after 30 minutes, amounts that differ, or refunded at Razorpay without us recording the payment → an open `PaymentIssue` for the shop. Issues are unique per (kind, payment), so daily runs over overlapping windows don't duplicate them, and a resolved issue stays resolved. Refunds still pending 30 minutes after sending are asked about and settled (`settleRefund`, now shared with the webhook). The shop sees open issues on `/admin/payments` (Check now, Mark resolved with a note, recent runs), in the sidebar badge and as a dashboard banner. Vercel Hobby allows daily crons only, hence once a day plus the button. Because QA and local development share one Razorpay test account, each payment carries `SITE_ID` in its Razorpay notes and a site skips payments tagged by another; untagged unknown payments are still flagged (production will have its own live account anyway).

**D-059 · Sessions live in the database, so they can be revoked** (2026-12-10, v0.9.0, plan P2.1)
Replaces the 30-day HS256 JWT (`jose`, now removed), which couldn't be revoked and carried a role that middleware trusted. A login creates a `Session` row (migration `20261211000000_sessions`); the cookie (`__Host-tbs_sid` in production: forces Secure, path /, no Domain; `tbs_sid` in dev because `__Host-` needs https) holds a random 32-byte token and the DB keeps only its SHA-256, so a database leak doesn't hand out live logins. Every server check (`getSession` → `getUser`/`requireUser`/`requireAdmin`) looks the row up (one query per request via React `cache`) and reads the role from the user row; deleting or revoking a row logs that device out on its next request. Middleware (edge, no Prisma) only checks that the cookie exists, a cheap redirect; the real guard is server-side (matches P2.6). Lifetime: 30 days idle, sliding (`lastSeenAt`/`expiresAt` written at most once an hour), hard cap 180 days. Revoked: on logout (that row), "Log out of all devices" (all rows), and when a login promotes someone to ADMIN (their older sessions). Phone numbers can't be changed yet; when they can, that must revoke too. Old JWT cookies are ignored and deleted, so everyone logs in once after the update. Rows are kept 7 days after ending (for the device list and investigations) and then pruned by the daily expire-orders cron. Admin sessions get their own shorter limits in P2.2.

**D-060 · Admin two-step login, admins in the database, step-up for risky actions** (2026-12-10, v0.10.0, plan P2.2)
The phone OTP alone now only gives a shop login. The admin panel also needs a TOTP code (any authenticator app), entered **per session** (`Session.mfaAt`): an admin who logs in on a new phone enters it there too. Admin access lasts 12 hours at most and ends after 1 hour idle (`adminSeenAt`, updated at most once a minute), then the code is asked again; the shop session itself carries on (no new phone OTP). This is the plan's "separate login": a second step on the same login rather than a second account, so admins can still shop with their own number.
- TOTP is implemented in-house (`lib/totp.ts`, ~60 lines, unit-tested against RFC 6238/4226 vectors) instead of `otplib`: one small, auditable dependency-free file. `qrcode` renders the setup QR on the server (SVG). The secret is AES-256-GCM encrypted with a key derived from AUTH_SECRET (rotating AUTH_SECRET = admins set up again). A code's 30-second step can't be reused (guarded update on `totpLastStep`). 5 wrong codes lock the check for 15 minutes. 10 backup codes, HMAC-hashed, shown once.
- Roles move to the database: `OWNER` (manages admins) and `ADMIN`. The migration makes the oldest admin the owner. `ADMIN_PHONES` no longer promotes anyone; it only creates the first owner on a fresh database (while there is no owner). Owners add admins by phone, change roles, remove them (role CUSTOMER, sessions revoked, authenticator wiped) and reset lost authenticators; an owner can't change themselves (no lock-out by accident; a second owner can).
- Step-up: refunds, cancelling an order with captured online money (it refunds), deletes, CSV exports and admin management need the code entered in the last 5 minutes. Server actions return `{ needsCode }` and the browser asks in a dialog and retries, so the action code stays one function; export routes refuse with 403 and the export buttons ask first.
- Also fixed on the way: admin pages relied on the layout's `requireAdmin`, which Next.js doesn't re-run on client navigation; every admin page now checks for itself.
- Not done: IP allowlist (optional in the plan; needs Vercel Firewall on a paid plan). QA: the owner (9999999999) must set up an authenticator on first admin visit after deploy; whoever demos to the client needs it on their phone, or the owner adds the client as an admin with their own number.

**D-061 · Admin audit log: one readable line per action, written by the action** (2026-12-10, v0.11.0, plan P2.3)
`AuditLog` rows are written explicitly by each admin action (`audit()`), not by a Prisma middleware/extension that watches every write: an action knows *why* (order TBS-X cancelled, refund reason, export with 606 customers) and can write one readable `summary` the owner understands, plus only the fields that changed (`before`/`after`). A generic DB hook would log rows nobody can read and miss non-DB events (CSV downloads, wrong codes). The cost is discipline: new admin actions must call `audit()` (noted in architecture.md).
- Written after the change succeeds, outside its transaction, best effort: if the log write fails the change stands and the error goes to the server log. Putting it inside every transaction would let a logging failure block refunds and cancellations.
- Actor copied in (`actorLabel`) with no foreign key, so entries survive removing an admin or deleting a user. Append-only by convention: no code updates or deletes it (a DB-level guard, e.g. a role without UPDATE/DELETE, can come with P4/P5).
- Covers what the plan asked (every admin mutation + CSV exports) and admin sign-in events (setup, sign-in, wrong code, backup code) and the owner bootstrap. `OrderEvent` stays the order's own history.
- Viewer: `/admin/activity`, owner only (it's oversight of the team). "Needs attention" = exports, wrong codes, refunds, deletes and admin changes.

**D-062 · Login-code abuse limits in Postgres, Turnstile on the login form** (2026-12-10, v0.12.0, plan P2.4)
SMS pumping (bots requesting codes for many numbers to earn from or run up SMS charges) was only limited per phone. Now, cheapest check first: Indian mobile only (already) → Cloudflare Turnstile → per-IP (10/h, 30/day) and per-network (/24 or /64, 60/h) → per-phone (unchanged) → a store-wide daily cap (`OTP_DAILY_CAP`, default 300 per IST day) → send. Checking codes is limited per IP too (30/15 min) on top of 5 tries per code.
- **Postgres, not Upstash (plan deviation):** one atomic upsert per check on a `RateLimit` table (fixed windows; the window number is in the key). At this store's traffic that is a few extra writes per login, and it needs no new vendor account, env vars or billing. Only `lib/rate-limit.ts` knows where counters live, so moving to `@upstash/ratelimit` later (P4, or if login traffic grows) touches one file. P2.9 will reuse it.
- Per-IP limits aren't tighter because Indian mobile carriers put many customers behind shared addresses (carrier NAT).
- **Daily cap:** admins are counted but never refused, so the shop can always get in; when it's hit the dashboard says so and suggests raising the cap if it's a real sale. An alert (email/WhatsApp) comes with P3.1.
- **Turnstile:** always on when configured (not just after the first send: simpler, and its "interaction-only" mode is invisible for nearly everyone). It runs per send (fresh token each time, also for Resend). If Cloudflare is unreachable the server lets the request through (IP and daily limits still apply) instead of locking everyone out. Keys are read on the server and passed to the page, so changing them needs no rebuild. CSP (P2.7) must allow `challenges.cloudflare.com` (script + frame).

**D-063 · Launch lock: settings checked at server start, demo shortcuts dead once LAUNCHED=true** (2026-12-10, v0.13.0, plan P2.5)
`src/instrumentation.ts` runs `lib/env.ts` `assertEnv()` once per server instance (Next's startup hook) instead of importing a check into `db.ts`: it runs before any request, and doesn't run in unit tests or scripts that import the DB. Two lists:
- **errors** always stop the server, but only for settings that already break the store at runtime (missing DB/AUTH_SECRET, unknown payment provider, a provider chosen without its keys, half-set Turnstile). Keeping this list narrow means adding the check can't take a working site (QA) down; Vercel hides sensitive values on `env pull`, so QA's could not be verified in advance.
- **launch** = everything that must not face real customers (on-screen codes, admin PIN, console SMS, test gateway or Razorpay test keys, no webhook secret, short/example AUTH_SECRET, no CRON_SECRET, no Turnstile, no Blob storage). Before launch they're logged at start and listed for owners ("Ready for real customers?" on Admins & security). With `LAUNCHED=true` they stop the server.
- Belt and braces: once launched, the demo code paths refuse on their own (`otpDevMode()` false, PIN ignored, dummy gateway and console SMS throw), so a guard bypass still can't open the shortcuts.
- The PIN code path stays until launch day (the client demo uses it); P5.5 removes it. Verified: `LAUNCHED=true next dev` with local demo settings refuses to start and lists them.

**D-064 · Every entry point checks its own caller and input; `parseArgs` for arguments the UI controls** (2026-12-10, v0.13.1, plan P2.6)
Audited every Server Action and route (table in the P2.6 session log). Form input keeps `safeParse` with a friendly `{ error }`. Plain arguments that our own UI always sends correctly (ids, enums, booleans, quantities) go through `parseArgs` (`lib/validate.ts`), which throws instead: a bad value there means a direct call or a tampered request, so a generic error page is fine and the action body stays short. Limits chosen: cart quantity 1–10 per product (bags and bottles, not bulk orders; the guest cookie is cleaned on read too), ids ≤ 64 chars, bulk selections ≤ 200, notes ≤ 500, price ≤ ₹10,00,000, stock ≤ 1,00,000. Real issue found: `setProductFlag` wrote whatever field name it was given, so a direct admin call could change price or stock without the editor (and outside the audit wording); now limited to the three flags. No ownership gaps found: customer actions and pages already look orders up by `userId`, and prices are recomputed from the database at checkout. Rate limiting the public pincode route is P2.9.

**D-065 · Security headers; nonce CSP with strict-dynamic, report-only until CSP_ENFORCE=true** (2026-12-11, v0.14.0, plan P2.7)
- Static headers live in `next.config.ts` (HSTS without `preload`: preloading is hard to undo and the real domain isn't settled; `X-Frame-Options: DENY` alongside `frame-ancestors 'none'` because the CSP starts report-only).
- The CSP uses a per-request nonce with `'strict-dynamic'` rather than a host allowlist: Razorpay's checkout.js and Turnstile are injected by our own nonced code, so they inherit trust, and an XSS that gets a `<script>` into the HTML can't run it. Host entries are kept only as the fallback for old browsers. `style-src 'unsafe-inline'` is accepted: React style props need it and styles can't run code; removing it would mean rewriting every dynamic width/height.
- Report-only first, as the plan says, on an env switch (`CSP_ENFORCE`) rather than a code change, so turning it on (or off in an emergency) needs only a redeploy. Not enforcing is a launch-checklist item. Verified enforced before shipping: dev with Turnstile test keys (login) and Razorpay test mode (full netbanking payment → order PAID), and a production build (no console errors, client interactivity works, all scripts nonced).
- Reports go to our own `/api/csp-report` (server log, capped body, nothing stored) instead of a reporting service; a vendor (Sentry) can take them when P3.1 adds error tracking.
- Middleware now runs on every page, not just signed-in routes. It's a few microseconds of edge work per page; static files, images and API routes are excluded.

**D-066 · Repair migration for the empty v0.8.2 refund migration; migrations are checked by replay** (2026-12-11, v0.14.0)
QA's `/admin` failed ("Application error", digest 2056896723; Vercel log: `column Refund.sentAt does not exist`), and the Razorpay `refund.processed` webhook failed the same way. Cause: `20261210220000_refund_sending` contains only `-- AlterTable`. It was generated with `prisma migrate diff --from-url <local DB>` after the local DB already had the columns (and stderr went to /dev/null), so the diff was empty; local never showed the problem. Replaying all migrations into an empty database showed exactly three missing columns (`Refund.error`, `processedAt`, `sentAt`). Fix: a new migration `20261211040000_refund_columns` with `ADD COLUMN IF NOT EXISTS`, not an edit to the old file (QA has it recorded as applied, so edits would never run, and a checksum change confuses `migrate deploy`). Rule (CLAUDE.md): read every generated `migration.sql`; check drift by replaying into a throwaway DB. CI (P3.2) should run that replay-and-diff on every push.

**D-067 · Uploads: sniff, re-encode with sharp, strip metadata, Blob-only outside dev** (2026-12-11, v0.15.0, plan P2.8)
Before, the server trusted the browser's MIME type and stored the bytes as sent (with EXIF, so customers' review photos could carry their home's GPS position; the browser's canvas compression only removed it for files over 300 KB). Now `processImage` checks the first bytes, then decodes and re-encodes every photo to WebP with sharp. Re-encoding (rather than only stripping EXIF tags) is the robust choice: it removes every metadata block and anything appended or hidden in the file (polyglots), normalises orientation and size, and a file sharp can't decode is refused. Costs: ~50–150 ms CPU per photo on the server, and a small quality loss (q82), acceptable for product and review photos. `limitInputPixels` 40 MP stops decompression bombs. GIF is no longer accepted (nothing used animation; the plan's allowlist is JPEG/PNG/WebP). HEIC that the browser can't convert is refused with a clear message (iPhones normally convert on upload). The `/uploads` disk route 404s whenever Blob is configured, so user files are only ever served from Blob's separate origin in QA/production. Review photos are limited per customer per day (5 reviews with photos) using the P2.4 Postgres limiter; admin uploads aren't limited.

**D-068 · Leaving the admin sign-in page is a full page load** (2026-12-11, v0.15.0)
QA: "Application error: a client-side exception" on `/login/2fa?next=/admin`. Reproduced only on a production build: the browser requested `/login/2fa` in an endless loop. In production, Next.js prefetches `<Link>`s and keeps their answers briefly in the client router cache; the answer for `/admin` fetched before the code was entered was "redirect to /login/2fa". After the code, `redirect("/admin")` from the server action (and the `<Link>` "Continue to admin") navigated client-side, reused that cached redirect, and the 2FA page (now "ok") redirected back to /admin, forever. Dev never prefetches, so it never showed there. Fix: `verifyAdminCode` returns `{ done: next }` and the page calls `window.location.replace(next)`; the "Continue to admin" buttons are plain `<a>`. A full load drops the router cache. Rule: any page that changes what a cached route would answer (sign-in steps) should leave with a full load, not `redirect()` from an action or a `<Link>`. Test auth flows on a production build (`next build && next start` in a scratch copy), not only `next dev`.

**D-069 · Limits on orders, reviews, PIN lookups, search and exports; a cap on unpaid orders** (2026-12-11, v0.16.0, plan P2.9)
Same Postgres limiter as D-062 (not Upstash; see there). All numbers in one place (`lib/limits.ts`) and set far above real use. Choices:
- **Orders:** besides 10/hour per customer, at most 3 unpaid orders holding stock per customer. Holding stock is the real abuse (one account placing orders it never pays to empty the shelves for 15 minutes at a time); a count of current holds stops it directly, where a rate limit alone would still allow 10 holds. Counted per customer, not IP: placing an order needs a login, and logins are already limited.
- **Search:** per IP, because it's public. Over the limit the page still works (the whole catalog, with a notice) rather than an error, so a shared carrier IP can't break shopping for others; the expensive part, the ILIKE scan, is what's skipped. Query length capped at 100 characters.
- **PIN lookups:** per IP; the CDN answers repeat PINs for 30 days, so only new PINs count. A refused lookup just means the customer types city and state.
- **Exports:** per admin, on top of the step-up code (D-060), so a stolen admin session can't pull the customer list in a loop.
- Not added: the admin code check already locks after 5 wrong codes (D-060); login codes have their own limits (D-062).

**D-070 · India time everywhere, enforced by a test** (2026-12-12, v0.16.1, plan P2.10)
Vercel renders on UTC; the developer's laptop is on IST, so a date formatted without `timeZone` looks right locally and is wrong live. An audit found the admin already passed `timeZone: "Asia/Kolkata"` everywhere and day boundaries already used IST helpers; four customer-facing gaps remained (order list dates, "Placed …" on the order page, footer year, release dates parsed in server-local time). Fixed, and the IST helpers moved to `lib/dates.ts` (pure, importable anywhere; `admin-data` re-exports). Rather than wrapping every call in a formatter (20+ call sites, little gain), a guard test scans `src/` and fails on any `toLocale*String` with date parts but no `timeZone`, and on `getFullYear/getMonth/getDate/getDay/getHours/setHours/setDate` (calendar maths on the server clock); the client date pickers are allowlisted (they use the admin's device clock on purpose). Vitest now runs with `TZ=UTC`, like Vercel. Not done: setting `TZ` on the server (Vercel reserves it, and it would hide bugs instead of fixing them).

**D-071 · Sentry for errors, JSON logs with scrubbing, owner alerts through Sentry + a chat webhook** (2026-12-12, v0.17.0, plan P3.1)
- **Sentry (`@sentry/nextjs` v11)** on server, edge and browser, off until `NEXT_PUBLIC_SENTRY_DSN` is set (one public value for all three runtimes; the browser needs it at build time). Free plan covers this store. Errors only: no tracing (`tracesSampleRate` 0, tree-shaken out) and no session replay (it would record what customers type at checkout).
- **Privacy:** `dataCollection` turns off cookies, bodies, user info and response headers; `beforeSend` (`lib/sentry-scrub.ts`) also drops cookies/body, keeps only a few request headers and the user id, and runs every message, URL, breadcrumb, tag and extra through `lib/redact.ts` (phones → `+91******3210`, emails removed, secret/personal keys dropped). Same scrubber for the logs. Verified end to end against a fake Sentry ingest server: server render, route and browser errors arrived with 0 raw phone/email matches.
- **Browser cost:** loading the SDK with the page added 71 kB to every page's first load (102 → 173 kB shared). Now `instrumentation-client.ts` loads it after the page is idle and replays errors that happened before; error pages load it on demand (`lib/report-client-error.ts`). Shared JS is 105 kB (+3 kB). Trade-off: an error in the first second or two is reported a moment later, and one that crashes the tab before idle is lost; acceptable for an errors-only setup. Middleware grew 35 → 88 kB (server-side only, under the edge limit).
- **Tunnel** `/monitoring` on our own domain (`serveTunnelIntegration` + browser `tunnel`): the CSP stays `connect-src 'self'` (no Sentry host to add) and ad-blockers don't drop reports. Excluded from the middleware matcher.
- **Logs:** `lib/log.ts`, one JSON line in production (`level, scope, msg, …fields`), readable text in dev; `log.error` also goes to Sentry, grouped by scope + constant message (ids go in fields). `requestId` = Vercel's `x-vercel-id` on payment paths. The console SMS provider no longer prints login codes on Vercel (QA logs held them); locally it still does (phone masked).
- **Alerts:** `alert(kind, msg, fields)` in `lib/alerts.ts` → error log + Sentry issue per kind tagged `alert` (a Sentry alert rule emails the owner) + optional `ALERT_WEBHOOK_URL` (Telegram/Slack/Discord/Google Chat), throttled to one message per kind per 30 min with the Postgres `RateLimit` table so an attack can't flood the phone. Kinds: webhook signature failures, webhook processing failures, payment mismatches (amount, other order's payment, unknown order), automatic refunds, refund failures, reconciliation problems, SMS failures, OTP daily cap. **5xx spikes** are a Sentry alert rule on error volume (every unhandled error reaches Sentry via `onRequestError`), not code. Email/WhatsApp from the app weren't built: no email provider exists yet and WhatsApp needs a paid BSP; Sentry already emails and Telegram is free.
- **Error pages:** there were none (customers saw Next's bare "Application error"). `app/error.tsx` (store look, Try again / Home, shows the digest as "Reference", which is the same id in the server log) and `app/global-error.tsx` (inline styles, for a broken root layout).
- Launch checklist (`lib/env.ts`) lists "Errors aren't tracked" and "Nobody is told about payment problems" until set up. Setup steps: `docs/context/monitoring-setup.md`.
- Not done: Next prints thrown errors to the server log itself, unscrubbed (we can't hook that line); errors rarely contain personal data, and Sentry's copy is scrubbed. CSP reports still go to `/api/csp-report` (now a structured `csp` log line), not Sentry.

**D-072 · No loading boundary at the app root (workaround for a React/Next production hang)** (2026-12-12, v0.18.0)
Found by the new E2E run on a production build: admin forms that stay on the page after submitting (Save & ship, Save note, Save tracking…) saved correctly, but the button stayed on "Saving…" until a reload. The action's response arrived complete in ~110 ms and the browser showed no errors. It was already in v0.16.1 (built and checked); it doesn't happen on `next dev`, and it doesn't depend on the CSP mode or the screen size. Known upstream bug: React's lazy/Suspense handling can miss a resolved promise, so a transition never commits (facebook/react#35399, vercel/next.js#86055); it's worse with a `loading.tsx` above the page. Fixed in Next 16.3.0; no 15.5.x backport (15.5.29 is the last 15.x). Our root `src/app/loading.tsx` wrapped every route, the admin included. Removing it fixed the hang in a production build.
- Change: the home page and its skeleton moved to `src/app/(home)/` (a route group: same URL `/`), so that skeleton wraps only the home page. Store routes with their own `loading.tsx` keep them (account, cart, community, orders, products, product page; releases got one). **Admin, checkout, pay and login have no loading boundary on purpose**: they're the forms where you stay on the page after submitting (errors, a failed payment), which is where the hang shows. They lose the instant skeleton on tap (D-045); the tab bar's optimistic state still answers taps.
- Still exposed until Next 16: store pages that keep a skeleton and have stay-on-page actions (cart quantity, account name, reviews). The E2E's add-to-cart passes on a production build; the risk is intermittent.
- **Update (v0.19.0, D-074): the hang is fixed in Next 16; this layout is kept, restoring skeletons is optional.** Originally: remove this workaround after the Next 16 upgrade (plan P3.2b): put the root `loading.tsx` back if wanted. The E2E admin test (Save & ship + Save note, on `E2E_SERVER=prod`) is the regression check.

**D-073 · Three test layers: unit (Vitest), integration on a real Postgres, E2E in a browser** (2026-12-12, v0.18.0, plan P3.2)
- **Unit** (`npm test`, 243): pure logic, as before; added money/shipping and phone normalisation. `*.db.test.ts` and `e2e/` are excluded.
- **Integration** (`npm run test:db`, 19): `scripts/test-db.mjs` starts its own `prisma dev -n tbs-test` (or uses `TEST_DATABASE_URL` in CI), applies every migration, then runs `vitest.db.config.ts`. Each test truncates all tables (`src/test/fixtures.ts`). Covers stock holds (including races for the last items), `markOrderPaid` (idempotency, simultaneous duplicates, wrong amount → refund, paid twice → refund, other order's payment, cancelled order), expiry (stock back, late payment re-holds or refunds), webhooks (redelivery skipped, failed processing retried, failed payment, unknown order). Uses the dummy gateway's real signed payments. Refuses non-local databases unless `CI=true`. Locally PGlite serves one connection at a time, so the races run serialised; real concurrency is checked in CI against a real Postgres (P3.3). PGlite also needs `pgbouncer=true` (no prepared statements) for the app client and the plain URL for migrations.
- **E2E** (`npm run test:e2e`, 9, Playwright, iPhone 13 size): `scripts/test-e2e.mjs` uses its own `prisma dev -n tbs-e2e` (or `E2E_DATABASE_URL`), migrates, seeds the catalog, creates an E2E admin with a known authenticator secret (`e2e/setup-db.ts`), and Playwright starts its own server on :3200 with the test gateway, on-screen codes, admin PIN and **CSP enforced**, built into `.next-e2e` (`NEXT_DIST_DIR`) so it never touches a running dev server's `.next`. `E2E_SERVER=prod` uses a production build (auth and router behave differently there: D-068, D-072); run it before releases. The India Post lookup is answered by the test (external). Expiry and duplicate webhooks are integration tests rather than E2E (no waiting 15 minutes; the webhook route needs Razorpay).
- Gotchas: a second login for the same number within 30 s is refused (resend cooldown), and 6 digits auto-submit; the specs reuse a saved session instead. Not-found pages under a streaming route answer 200, so tests assert the page, not the status.

**D-074 · Next.js 16 (Turbopack, `proxy.ts`), React 19.3** (2026-12-12, v0.19.0, plan P3.2b)
Next 15 gets security releases only until 2027-01-31; Next 16 is Active LTS and fixes the D-072 hang at its root (16.3.0). Upgraded `next` and `eslint-config-next` 15.5.29 → 16.5.1, `react`/`react-dom` 19.1.0 → 19.3.1. `@sentry/nextjs` 11.27 already supports 16 (no change).
- **Middleware → proxy:** `src/middleware.ts` is now `src/proxy.ts` with `export function proxy`; same matcher, same job (CSP nonce + cheap login redirect; still never the guard, D-064). The proxy runs on **Node.js only** (no edge runtime), so nothing of ours runs on edge any more: `src/sentry.edge.config.ts` was deleted and `instrumentation.ts` loads only the server config. The Sentry option `webpack.autoInstrumentMiddleware` was dropped (webpack-only, and it was off).
- **Turbopack** builds by default (dev and build). `withSentryConfig` works with it; its `bundleSizeOptimizations` are webpack-only, but the browser SDK is lazy-loaded anyway (checked: no Sentry SDK in the first load). `NEXT_DIST_DIR`/`distDir` work. `next build --webpack` still works if Turbopack ever has to be ruled out.
- **ESLint:** `eslint-config-next@16` ships a native flat config (`eslint.config.mjs` imports `eslint-config-next/core-web-vitals` and `/typescript`; `@eslint/eslintrc` removed). It brings `eslint-plugin-react-hooks` 7, whose React Compiler rules flagged 31 long-standing, working patterns (state reset on route change, ref objects returned from `usePopover`, a counter in `Select`'s render). `react-hooks/set-state-in-effect`, `/refs` and `/immutability` are **warnings**, not errors: they only matter with the React Compiler, which we don't use. Clean them up before ever turning on `reactCompiler`.
- **tsconfig:** Next sets `"jsx": "react-jsx"` and adds `.next/dev/types` (dev now builds into `.next/dev`, so `next dev` and `next build` no longer overwrite each other). Kept in the compact form.
- **`AGENTS.md`:** written (and re-written) by `next dev`; points coding agents at the docs bundled in `node_modules/next/dist/docs/`. Committed as-is.
- **Nothing else applied:** no sync request APIs (all `cookies()`/`headers()`/`params` were already awaited), no `next/image`, no parallel routes, no `revalidateTag`, no AMP/runtimeConfig. `experimental.serverActions.bodySizeLimit` still works.
- **Bundle cost:** about +30 kB gzipped JS per page on first visit (home 152 → 182 kB; measured by fetching every script a page loads, both builds against the same DB). The same with webpack, so it's the framework: ~+20 kB Next's new client router (segment cache, incremental prefetch), ~+10 kB React 19.3. Accepted: staying on a supported version isn't optional.
- **D-072 status:** checked that the hang is gone: with a `loading.tsx` put back at the app root, the production-build E2E admin test (Save & ship + Save note) passes. The workaround's layout (home skeleton in `(home)/`, no skeleton on admin/checkout/pay/login) is **kept for now**; restoring skeletons there is optional, a UX choice rather than a fix.
- **Verified:** tsc, lint, 243 unit, 19 integration, 9 E2E on dev and on a production build (CSP enforced); by hand at 390×844: admin 2FA setup + sign-in, every admin page (dashboard, reports, payments, activity, team…), a Razorpay test payment (Netbanking → SBI → Success) and a Razorpay refund of it; no console errors, CSP violations or server errors.

**D-075 · CI runs on the owner's machine (`npm run ci` + pre-push hook), not on GitHub runners** (2026-12-12, v0.19.1, plan P3.3)
The plan said GitHub Actions on every PR plus branch protection. The owner chose local CI instead (worried about Actions limits; note that standard runners are free for public repos like this one) and merges every PR personally, so no branch protection.
- **`npm run ci`** (`scripts/ci.mjs`), stops at the first failure: `prisma validate` → `tsc` → `eslint --quiet` (errors only) → unit → `npm audit --audit-level=high` → a fresh `prisma dev -n tbs-drift` (recreated every run), every migration applied, `prisma migrate diff --from-url … --to-schema-datamodel … --exit-code` (catches empty/missing migration SQL, D-066; checked: an unmigrated column exits 2) → `npm run test:db` → `E2E_SERVER=prod npm run test:e2e`. About 1 minute. `--quick` skips E2E (never marks anything green).
- **Gate:** `.githooks/pre-push` runs it when pushing to `main` (which deploys) and stops the push on failure; other branches push freely; `git push --no-verify` is the emergency bypass. It refuses if non-`.md` files are uncommitted (they'd be tested instead of the pushed commit). `core.hooksPath=.githooks` is set by `npm install` (`prepare` → `scripts/install-hooks.mjs`; skipped on Vercel/CI).
- **Commit status on GitHub:** the hook passes `--status <sha>`. The commit isn't on GitHub yet during pre-push, so on success `ci.mjs` starts a detached `--mark-when-pushed` job that waits (≤5 min) for the commit to arrive and posts `local-ci: success`; a failed run stops the push, so nothing is marked. PR mode posts pending/success/failure directly. Never fails the run. **PRs (Dependabot or others):** `npm run ci -- --pr <n>` checks the PR head out into a temporary git worktree, `npm ci`, runs everything there, marks the commit, removes the worktree. Merge only when it's green.
- **GitHub workflow kept, manual only:** `.github/workflows/ci.yml` (checks / database / e2e jobs on a Postgres 17 service container, real concurrency) runs only via "Run workflow". Uncomment its `pull_request`/`push` triggers to make it automatic. Verified locally against `postgres:17` in Docker in a clean copy with no `.env` (all green; integration tests 3× with real concurrency).
- **Dependabot** (`.github/dependabot.yml`): npm weekly (Monday 06:00 IST), groups `nextjs` (next, eslint-config-next, react, react-dom, @types/react*), `prisma`, `@sentry/*`, and one `minor-and-patch` PR for the rest; other majors arrive alone. GitHub Actions monthly. Security updates come immediately via the repo settings (Dependabot alerts + security updates). Nothing auto-merges.
- **Audit cleanup** so the gate starts green (was 11 advisories, all transitive or dev-only): vitest 3 → 4.1.12 (drops tinypool); `overrides` in package.json pin patched versions inside their parents: `@vercel/cli-config` → zod ^4.6.7, `@prisma/config` → deepmerge-ts ^8.0.2 and effect ^3.22.6 (the CLI config loader only calls `deepmerge()`; `prisma validate/generate/migrate` checked). The real fix for the Prisma ones is Prisma 7 (major; separate item). **Remove an override once its parent ships the fix** (`npm ls <pkg>` to check).

**D-076 · Staging = today's QA; production is a separate project; previews on a Neon branch** (2026-12-12, v0.20.0, plan P3.4)
The plan assumed this Vercel project would become the live store, with staging in its Preview environment. With real production being set up separately, the owner chose: **thebagstudio-mvp (+ its Neon DB, Razorpay test keys, demo logins) is staging**; the live store will be **its own Vercel project and Neon project** that deploys the **`production` branch**. Live secrets never sit in the same project as test ones.
- **Flow:** feature branch → (optional) preview deployment → `main` (pre-push CI, D-075) → staging → check by hand → `npm run promote` fast-forwards `production` → live. `scripts/promote.mjs` refuses unless the commit is on `origin/main`, has `local-ci: success` and the Vercel status `success` (staging deployed it), and is a fast-forward of `production`; it lists what goes live and asks for "yes". `.githooks/pre-push` applies the same checks (`--check`) to any push to `production` and refuses to delete it. The `production` branch doesn't exist yet: the first promote creates it, once the live project is set up.
- **`APP_ENV`** (`lib/app-env.ts`): `production` | `staging` | `preview` | `local`. Unset is never production (Vercel → staging/preview, else local). Set in Vercel: staging project Production scope `APP_ENV=staging`, Preview scope `APP_ENV=preview`; the live project must set `APP_ENV=production`.
  - Non-production: an amber `EnvBanner` (root layout, shop and admin; status colour, D-039), `robots.txt` `Disallow: /` (`src/app/robots.ts`; production disallows only private paths), and `X-Robots-Tag: noindex, nofollow` on every response (`next.config.ts` headers, decided at build time, so `APP_ENV` must be set before the build).
  - `lib/env.ts` errors (server won't start): an unknown `APP_ENV`; `rzp_live_` keys outside production; `LAUNCHED=true` outside production. Launch item: "this copy isn't marked as the live store".
- **Previews** (branch/PR deployments of the staging project, behind Vercel's deployment protection): one shared Neon branch named `preview`, copied from staging (`npm run preview-db -- setup|reset|status`, `scripts/preview-db.mjs`, Neon API with `NEON_API_KEY`). Preview-scoped Vercel vars: its own `DATABASE_URL`/`_UNPOOLED`, own `AUTH_SECRET`, own `ADMIN_DEMO_PIN`, `APP_ENV=preview`, `OTP_DEV_MODE=true`, `SMS_PROVIDER=console`, `PAYMENT_PROVIDER=dummy` (Razorpay webhooks can't reach protected previews). Because previews have their own `AUTH_SECRET`, every copy clears admin authenticator setups, backup codes, sessions, login codes and rate limits; admins set up two-step login again on previews. A preview's migrations apply to the shared copy: `reset` to start fresh from staging. Photos uploaded on a preview go to staging's Blob store (shared token; test data only).

**D-077 · Health endpoint + outside uptime monitor** (2026-12-12, v0.20.1, plan P3.5)
Sentry and `alert()` only fire when the shop is running; a dead deployment or database can't report itself. So a service outside Vercel polls the shop.
- **`/api/health`** (GET and HEAD): `SELECT 1` through the app's Prisma client (same pooled URL the pages use) with a 5 s limit → 200 `{"status":"ok","checks":{"database":"ok"},"ms"}` or 503 `"down"`. Public and unauthenticated (monitors can't log in), so it returns no error text, hosts, version or settings; `Cache-Control: no-store` and `force-dynamic` so a CDN never answers for it. Outside the proxy (matcher skips `api/`), so no CSP/session work.
- **No rate limit:** a `lib/limits.ts` limit writes a counter row on every call, costing more than the check. Instead one result is reused for 5 s per server instance and concurrent calls share one query (`cachedHealthCheck`). Recovery is seen within 5 s.
- **No `alert()` on failure:** when the database is down, `alert()`'s own rate-limit write fails too, and the monitor already alerts. Failures are `log.error` (→ Sentry, grouped).
- **Monitor: Better Stack free plan** (10 monitors, 3-min checks, email, status page), as the plan suggested. Fallback: UptimeRobot free (50 monitors, 5-min checks; its current terms allow commercial use; it briefly didn't in late 2024). One comparison says Better Stack's free plan is meant for personal use: the owner checks its terms when signing up, and moves the live store to a paid tier or UptimeRobot if needed. The code doesn't care which monitor calls it. Three monitors per copy: health, home page (keyword), one product page. Alert after 2 failed checks so a cold start doesn't page anyone.
- **Interval vs Neon compute:** checks keep Neon awake (it sleeps after 5 idle min). Every 3 min ≈ always on ≈ 180 CU-hours/month at 0.25 CU, over the free plan's 100 CU-hours per project (Neon suspends the database when the quota runs out). Staging: every 30 min. Live: every 3 min (also avoids customer cold starts); revisit with the live Neon plan's price.

**D-078 · Catalog data cache (unstable_cache + tags), not page caching** (2026-12-12, v0.21.0, plan P4.1)
Every store visit ran 4–10 Postgres queries (the header's categories on every page, home rails, product page reviews/related, list + 4 facet groupBys). Under sale traffic that's the first thing to fall over.
- **Cache the data, not the pages.** The proxy gives every page a fresh CSP nonce (D-065) and the layout reads cookies, so HTML can't be cached or prerendered anyway. The plan's "split user-specific parts into client pieces" only pays off with cacheable HTML, so it wasn't done. Cached instead: the queries in `src/lib/storefront.ts`.
- **`unstable_cache`, not `"use cache"`.** In Next 16 `"use cache"` needs `cacheComponents: true`, which changes the whole rendering model (Suspense around every cookie read, no `dynamic` exports, Activity navigation), and its main win (static shells) is blocked by the nonce. Its default runtime store is per-instance memory on serverless. `unstable_cache` works without the switch and on Vercel uses the shared, tag-aware Data Cache. Revisit if the CSP moves away from nonces.
- **What's cached (all public; never phones, user ids or anything per visitor):** categories (1 h), home rails, product by slug, related products, browsing lists without a search (pages 1–20) with facets (60 s); reviews, histograms, review photos, community (5 min). Searches stay live (rate limited, D-069), as do stock on the product page (`liveStock`, one primary-key read), "my review", "bought it", cart and session.
- **Invalidation:** two tags, `catalog` and `reviews`. Admin product/category/stock/flag actions call `catalogChanged()`; review submit/hide/delete call `reviewsChanged()` (both tags: ratings live on products). Both use `updateTag`, so the person who made the change sees it at once. Per-product tags weren't worth it: admin edits are rare and clearing the catalog only means one recompute per entry as pages are visited.
- **Stock and ratings from orders aren't invalidated one by one.** Stock changes in many contexts (actions, webhooks, cron, the expiry sweep in a page's `after()` where `revalidateTag` is refused or lost). Cards' "Out of stock" overlay and ratings may lag up to 60 s; the product page reads stock live and placing an order checks stock atomically (D-050), so nothing can be oversold.
- **`revalidatePath("/", "layout")` is gone.** It marks every cached entry stale on every page (implicit layout tag), so each add-to-cart would have reloaded the catalog from the database. Customer actions (cart, orders, name, logout) now call `refresh()` (redraws the current page: cart badge, login state); `markOrderPaid` revalidates only `/orders/<id>` and `/orders`. `force-dynamic` on a page makes `unstable_cache` skip the cache, so it was removed from home and community. `src/lib/cache-guard.test.ts` fails if either comes back, or if `storefront.ts` selects phones or whole user rows.
- **Dates:** `unstable_cache` stores JSON, so a Date is a string on a hit but a Date on the first call. `lib/cache-codec.ts` encodes/decodes dates so both paths agree.
- **Keys include the deployment** (`VERCEL_DEPLOYMENT_ID`/commit), because Vercel's Data Cache outlives deploys: a deploy that changes a query's shape never reads the old shape. Each deploy starts cold.
- **Gotchas:** after `npm run db:seed` on a deployed copy, cached entries point at the old rows for up to 60 s (categories 1 h): redeploy or wait. Locally, Next keeps the cache in `<distDir>/cache/fetch-cache`; `scripts/test-e2e.mjs` clears it before each run. The product page fails (error page) when the database is down, because stock is live; home and lists keep working from the cache (checked).
- Measured: with the database unreachable, a warmed production build still served `/`, `/products` and category pages with all products.


**D-079 · Prisma on node-postgres (driver adapter) + attachDatabasePool; foreign-key indexes** (2026-12-12, v0.21.1, plan P4.2)
Before: Prisma's own Rust engine on Neon's pooled URL, no pool size or timeouts set (Prisma's default pool, `num_cpus*2+1`), and no indexes on most foreign keys.
- **Pooling: `@prisma/adapter-pg` + one `pg.Pool` per server instance, registered with `attachDatabasePool` (`@vercel/functions`).** That is the setup Neon and Vercel document for Fluid compute: the instance stays alive until idle connections close, so none are left half-open when it suspends (Prisma's engine has its own internal pool that can't be attached). Neon recommends TCP + a pool over its HTTP/WebSocket driver on Fluid. Prisma 6.19 supports driver adapters without a preview flag. The schema's `url`/`directUrl` still drive the CLI (migrations); scripts (seed, demo data, e2e setup) keep a plain `new PrismaClient()`.
- **Settings (`lib/db-config.ts`, unit-tested):** pool max 10 (Neon's PgBouncer takes 10,000 clients; Vercel advises against 1), idle timeout 5 s, connect timeout 15 s (a Neon compute waking from suspend). The URL's Prisma-era parameters still work: `connection_limit` = pool size (local `prisma dev` URLs say 1: PGlite takes one connection), `connect_timeout` in seconds; `pgbouncer`, `pool_timeout` etc. are dropped. `sslmode=require` is rewritten to `verify-full` (what pg does anyway, minus its deprecation warning; Neon's certificates are public) and `channel_binding=require` turns on SCRAM-SHA-256-PLUS. The pool's `error` listener logs (`log.warn`) instead of crashing when Neon closes an idle connection. No env change was needed in Vercel. `pgbouncer=true` isn't needed: the adapter sends unnamed statements, which suit PgBouncer's transaction mode (and Neon's PgBouncer supports protocol-level prepared statements anyway).
- **Gotcha:** raw SQL returning Postgres's `name` type fails to deserialize through the adapter: cast to `::text` (`src/test/fixtures.ts`).
- **Indexes (migration `20261212104613_p4_2_indexes`):** `Order(userId, createdAt)`, `OrderItem(orderId)`, `OrderItem(productId)`, `ProductImage(productId, sortOrder)`, `ReviewPhoto(reviewId)`, `Review(userId)`, `Review(createdAt)`, `Address(userId)`, `User(role, createdAt)`. Postgres doesn't index foreign keys by itself. Chosen from every `where` in the code and checked with `EXPLAIN ANALYZE` on a scratch copy grown to 5,000 products / 100,000 orders / 200,000 items / 30,000 reviews: whole-table scans of 30–40 ms (growing with every order) on "my orders", "has bought", order lists, a customer's spend and saved address all became index scans under 0.2 ms; card images 1.7 ms → 0.04 ms; dashboard new-customer count 15 ms → 0.9 ms.
- **Not done, on purpose:**
  - **Search index (`pg_trgm`/full text).** Search took 0.4 ms at 5,000 products, and its OR across six columns (one through the category join) wouldn't use trigram indexes without a rewrite. Revisit past ~20,000 products or if search shows in Sentry's slow traces. `pg_trgm` works on Neon and on local `prisma dev`.
  - **Read replica for admin reports.** At this size reports are a few ms. Revisit when they show up in slow traces.
  - **Prisma Accelerate.** Not needed with Neon's pooler.
  - **Home "review photos" query** (23 ms at 30,000 reviews: Prisma sorts photos through a join). It's cached for 5 min (D-078), so it runs a few times an hour.
  - `CREATE INDEX CONCURRENTLY`: Prisma runs migrations in a transaction, which forbids it; the tables are small now. Future indexes on big tables should use a hand-written migration without a transaction.
- **Region (for the live store's setup):** staging's Neon is in `aws-us-east-2` (Ohio) and Vercel functions default to `iad1` (Washington), which are close to each other. Customers are in India: create the live Neon project in **`aws-ap-southeast-1` (Singapore)**, the nearest Neon region (no Mumbai), and set the live Vercel project's **Function Region to `sin1`** in its dashboard (Settings → Functions), not in `vercel.json`, which staging shares. Functions and database must be in the same region: every page makes several database round trips.

**D-080 · Background jobs (P4.3) deferred** (2026-12-12, plan P4.3)
The owner chose to skip P4.3 for now and do the launch blockers (P5.x) first.
- **Why it can wait:** of the plan's list, only some exist, and none needs a queue today:
  - Login-code SMS has to go out during the request: the customer is waiting for it.
  - Order emails/WhatsApp aren't built.
  - Invoices are HTML pages, not PDFs.
  - Razorpay webhooks are processed during the request; on failure we answer 500 and Razorpay retries for 24 h (D-056).
  - Expiring unpaid orders: the `after()` sweep (at most once a minute per instance) plus a daily cron (D-050).
  - Reconciliation is daily plus a button (D-058); upload images are re-encoded during the request in well under a second.
- **Found while deciding:**
  - The Vercel team `sector-7` is on **Hobby**. Vercel allows Hobby for personal, non-commercial use only, so the live
    store needs **Pro** (about $20/month), which also allows crons every minute (Hobby: once a day; more frequent
    schedules fail the deploy).
  - Options compared for when it's picked up:
    - **Our own Postgres job table:** run in `after()`, retried by a per-minute cron on Pro. No new vendor. Recommended.
    - **Inngest:** free tier of 50,000 runs a month.
    - **Upstash QStash:** free tier of 1,000 messages a day, and each retry counts as one.
    - **Vercel Queues:** still in beta.
- **Revisit:** when order SMS/WhatsApp notifications are built (after P5.4), or when the team moves to Pro (then also make
  the expiry cron every 5 minutes and reconciliation hourly).

**D-081 · Compliance: policy pages, notice at login, customer data download and deletion, retention** (2026-12-12, v0.22.0, plan P5.1)
Razorpay's live activation and the Consumer Protection (E-Commerce) Rules 2020 need policy pages and the business's
details on the site. The DPDP Act 2023 + Rules 2025 (most duties from 13 May 2027) need a notice before consent,
rights handling, retention and breach steps. Full guide: `docs/context/compliance.md`.
- **One source of truth:** `src/data/business.ts`.
  - Business details are `null` until the owner gives them. Pages show a highlighted "[to be added]".
    `missingBusinessDetails()` is a launch item in `lib/env.ts` (`checkEnv(env, missing)`; `LAUNCHED=true` refuses
    to start).
  - Policy numbers reuse the checkout's own constants (`FREE_SHIPPING_ABOVE`, `SHIPPING_FEE`) and are checked
    against `ORDER_HOLD_MINUTES` (`business.test.ts`).
  - Nothing was invented: no legal name, address or officer.
- **Pages:** route group `src/app/(legal)/`, so URLs stay `/privacy`, `/terms`, `/shipping`, `/returns`, `/contact` and
  share one layout, policy pills and a skeleton. The privacy notice follows rule 3's checklist (each data item and its
  purpose, processors, retention, rights, withdrawal, Board complaint). Drafts for the owner and a lawyer to confirm.
- **Notice, not a checkbox:** the login form says "By continuing, you agree to our Terms and Privacy notice"
  (links), and logging in is the affirmative act. `User.policyVersion`/`policyAcceptedAt` record which version was
  accepted; a new `POLICY_VERSION` is recorded at the next login. A mandatory tick-box was rejected: friction on a
  phone login for no extra protection, since orders rely on "legitimate use" (s.7(a)) anyway. Checkout shows which
  policies an order agrees to. The old unlinked line under the login card was removed.
- **Self-serve rights** (`lib/my-data.ts`):
  - **Download:** `/account/data`, JSON, 5 a day. Excludes the admin's private order note, internal ids, and token or
    code hashes.
  - **Delete:** the customer types DELETE.
    - Refused while an order is open (unpaid, or paid and not delivered) and for staff accounts.
    - Erases name, phone (→ `deleted:<id>`, the number can sign up afresh), addresses, cart, reviews and photos (files
      too, `deleteImages`), sessions, login codes and two-step secrets. A transaction re-checks for an order placed
      in another tab (`OpenOrderError`).
    - Keeps orders, payments and refunds, with their delivery details, for 8 years (GST).
    - The user row stays (orders point at it) with `deletedAt`; the admin shows "Deleted account" (`phoneLabel`).
    - Proof: an `AuditLog` row `customer.delete_account`, with no phone or name.
  - A request-only process (customer asks, owner deletes) was rejected: slower, and needs an admin tool anyway.
- **Retention:** sessions and login codes are kept 365 days after they end, then deleted by the daily cron (rule
  8(3): processing logs for at least a year). Supersedes D-059's 7 days for sessions. Rate-limit counters stay
  short-lived (they're counters, not logs).
- **Footer on phones:** it was desktop-only. Now it shows everywhere, with policy links in two columns and padding for
  the bottom nav, so the legal name and policies are reachable on the device most customers use.
- **Fixed on the way:** logout left the `__Host-tbs_sid` cookie on production builds. `cookies().delete()` sends no
  `Secure`, so browsers ignore it for a `__Host-` cookie. `endSession()` now sets the cookie empty with `maxAge: 0` and
  its original attributes. Account deletion depends on this; the E2E checks the cookie is gone.
- **Not done:** deleting orders after 8 years (first due 2034); consent for marketing (none is sent); cookie banner
  (only the strictly necessary session cookie is set; there's no tracking).

**D-082 · GST tax invoices and credit notes** (2026-12-12, v0.23.0, plan P5.2)
- **When:** the tax invoice is issued as the order ships (status → SHIPPED, or straight to DELIVERED for hand delivery),
  inside the same transaction as the status change. GST wants the invoice at or before the goods leave (s.31). An
  order cancelled before shipping never gets one, so its refund needs no credit note; GST on advances for goods was
  waived (notification 66/2017). Issuing at payment was rejected: every cancel-before-dispatch would need a credit note.
- **No invoice, no shipping:** if an item has no HSN code or GST rate (copied onto the item at order time, else the
  product's current values), shipping fails with a message naming the products (`TaxDataError`). A 0% or blank
  invoice would be silently wrong. Staging's sample products need their GST box filled in (or a reseed) before
  orders can be shipped there.
- **Numbers:** `TBS/<FY>/00001` and `CN/<FY>/00001`, one series each per financial year (April–March, India time),
  ≤16 characters (rule 46). Gapless and unique: the transaction locks the order row (`SELECT … FOR UPDATE`, so one
  order's documents never race) and bumps `InvoiceCounter` with `INSERT … ON CONFLICT DO UPDATE … RETURNING`, which
  holds the counter row until commit. A failure rolls the number back. Idempotent through `Invoice.key`
  (`invoice:<orderId>`, `credit:<refundId>`). Undoing "shipped" and shipping again reuses the invoice.
- **Maths** (`lib/gst.ts`, pure, unit-tested): prices include GST, so per line taxable = round(gross × 100 /
  (100 + rate)) and tax = the rest. CGST/SGST halves when the ship-to state is the shop's (`business.state`,
  Kerala), otherwise IGST. Delivery is part of a composite supply, taxed at the rate (and HSN) of the highest-value
  line. Credit notes share the refunded amount across the invoice lines by value (largest remainder), capped at
  what's left on the invoice. **For the accountant to confirm:** the delivery rule, the dispatch timing, and the rates.
- **Credit notes:** one per *processed* refund on an invoiced order, issued after the refund settles (`sendRefund`,
  `settleRefund`, `recordManualRefund` call `issueCreditNotes`, which never throws). A refund processed before the
  invoice existed gets its credit note once the invoice is issued. The daily reconcile cron runs
  `catchUpTaxDocuments()` for anything missed (and invoiced orders that shipped before v0.23.0).
- **Frozen documents:** `Invoice.data` holds the whole document as printed (seller, buyer, lines, totals), so it never
  changes when business details or products do. The amount columns copy its totals for the register. Rows are
  never edited or deleted (FKs are RESTRICT) and are kept with the orders for 8 years.
- **GSTIN:** printed as "[to be added]" until `business.gstin` is set, and it's now on the launch checklist. If the
  shop turns out not to be GST-registered (under the ₹40 lakh threshold, selling only on its own site), the
  documents need to become a plain invoice / bill of supply: a small change in `TaxDocumentSheet`. Ask the owner.
- **Packing slip:** the old `InvoiceSheet` was a price list, not a tax invoice; it's now `PackingSlip` (bulk print).
- **Not done:** B2B invoices with the buyer's GSTIN (no checkout field yet); e-invoicing/IRN (only above ₹5 crore
  turnover); amount in words (not required).

**D-083 · Journey suite and the issue framework** (2026-12-12, collaboration with Hazeena)
- **Why:** a second developer joined, newer to the code. Bugs need to arrive as GitHub issues she (and her Claude)
  can reproduce without asking, and layout problems on phone/tablet need finding systematically, not by luck.
- **A survey next to the gate, not a second gate.** `npm run test:journeys` reuses the E2E machinery (throwaway
  `tbs-e2e` DB, server on :3200) but has its own config, three screen sizes and a reporter that *collects*
  findings. `npm run ci` doesn't run it: heuristic checks would make pushes flaky. Pass/fail flows stay in `e2e/*.spec.ts`.
- **One map, three uses.** `e2e/journeys/map.ts` (roles, permissions, steps with "what you do / what should happen")
  feeds the tests (a step id must exist there), the run report and the committed `docs/testing/journey-map.html`, so
  the documentation can't drift from what's tested. Unautomated steps stay listed as `auto: false`.
- **Checks are generic** (sideways scroll, controls under fixed bars, overflowing button text, broken images, tap
  targets < 24px (WCAG 2.5.8), inputs < 16px on phones, unlabelled controls, console errors, crashes, 5xx/404), so new
  pages are covered without new code. False positives go into `known.ts` with a reason, not into issues.
- **Fingerprints** (kind + page path with ids masked + element + message without numbers) group the same problem
  across screen sizes and runs; the issue body carries it in a hidden comment, so filing is idempotent and a fixed
  problem that returns reopens its issue.
- **Screenshots on an orphan `issue-assets` branch:** `gh` can't attach images to issues, and an orphan branch can
  never be merged into code. The repo is public, so only local test data is ever screenshotted.
- **Skills** `report-issue` (gather repro + screenshots, dry run, file with the user's OK) and `fix-issue` (claim,
  branch, reproduce first, fix, re-run on all three sizes, PR with `Closes #n`, owner merges).

**D-084 · Regenerate package-lock.json instead of patching it** (2026-12-12, PR #15)
- `npm ci` (the first step of `npm run ci`) failed on `main` with "Missing: @emnapi/runtime / @emnapi/core /
  @emnapi/wasi-threads from lock file", on npm 10.9 and 11.4–11.6. Cause: bundled dependencies of the optional
  WebAssembly builds `@tailwindcss/oxide-wasm32-wasi` and `@img/sharp-wasm32` weren't recorded the way `npm ci`
  validates them. `npm install --package-lock-only`, removing just those entries, and a full `npm install` all
  reproduced the bad layout.
- A lock generated from scratch passes `npm ci` on npm 10 and 11, so that's what was committed. `package.json`
  unchanged; 13 resolved versions moved within their ranges (patch releases, packages moving in the tree, `vite`
  7 → 8, used only by vitest, which accepts both). Verified by the full `npm run ci -- --pr 15` and a staging deploy.
- If `npm ci` complains about missing bundled/optional packages again: regenerate from scratch in a clean folder
  (copy `package.json`, `npm install --package-lock-only`), check `npm ci --dry-run`, review the version diff.
