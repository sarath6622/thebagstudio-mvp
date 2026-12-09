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
                           ──► Payment gateway (Dummy now; Razorpay later)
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
- `src/app/products/[slug]/page.tsx` — gallery, price, stock, `AddToCart`, specs, reviews (histogram links `?stars=N`, `?photos=1` filter the list), customer photos (`PhotoLightbox`), related products.
- `AddToCart` (client) — desktop buttons + fixed mobile purchase bar positioned above the bottom nav (`bottom: 4rem + safe-area`). The page adds `pb-20` on mobile so content isn't hidden behind it.
- `ReviewForm` (client) — star picker, photos (compressed in browser via `lib/compress-image.ts`, previews with object URLs revoked on change, hidden `<input name="photos">` kept in sync with a `DataTransfer`). One review per user per product (`@@unique([productId,userId])`); re-submitting updates it; new photos replace old ones.
- `src/actions/reviews.ts` — validates (zod), saves photos, sets `verified` if the user has a PAID/SHIPPED/DELIVERED order containing the product, then `refreshRating`.
- `/community` — masonry grid of reviews that have photos.

## Cart, checkout, payment, orders
- `src/lib/cart.ts` — guests: JSON cookie `tbs_cart` `[{p,q}]`; logged in: `CartItem` table. `mergeGuestCart` on login. Max qty 10.
- `src/actions/orders.ts`:
  - `placeOrder` — validates address, re-checks stock, saves the address (one per user), creates Order with **price/name/image snapshots** in OrderItem (so later product edits don't change past orders), status `PENDING_PAYMENT`, then redirects to `gateway.createSession().redirectUrl`.
  - `completePayment` — called by the payment page. On success, in ONE transaction: conditional stock decrement (`updateMany where stock >= qty` — fails safely if someone else bought it), status `PAID`, remove those items from the cart. Cart is cleared only on success so a failed payment leaves the cart intact. COD skips the gateway.
- `AddToCart` "Buy now" adds to cart then goes straight to `/checkout` (login redirect handles guests). `CheckoutForm` defaults state to Kerala.
- `src/lib/payments.ts` — `PaymentGateway` interface; `DummyGateway` redirects to `/pay/[orderId]` (`components/DummyGateway.tsx`) which simulates success/failure. Swap for Razorpay here + add a webhook route that runs the same success transaction.
- Order statuses: PENDING_PAYMENT → PAID → SHIPPED → DELIVERED; PAYMENT_FAILED; CANCELLED. Admin cancelling a PAID/SHIPPED/DELIVERED order returns stock.

## Admin (`/admin`)
- Guarded twice: middleware (JWT role) and `app/admin/layout.tsx` → `requireAdmin()` (DB role); every admin action also calls `requireAdmin()`.
- `actions/admin.ts` — `saveProduct` (create/update, unique slug, upload new images, remove ticked images; prices entered in ₹ and stored in paise; MRP is clamped to ≥ price), `deleteProduct` (archives instead of deleting if it has orders), categories CRUD (can't delete a non-empty category), `updateOrderStatus`, review hide/delete (both call `refreshRating`).
- `ProductForm` — attribute inputs use `<datalist>` suggestions from existing values (`lib/admin-data.ts`) so colours/materials stay consistent — the filters group on exact strings.

## Images
- `src/lib/uploads.ts` — `saveImages(files)`: Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise `./uploads` (gitignored) served by `app/uploads/[file]/route.ts` (filename regex blocks path traversal).
- `src/lib/compress-image.ts` (browser) — resizes to 1600px / JPEG 0.82 before upload. Needed because Vercel rejects bodies > 4.5 MB; `next.config.ts` sets server action `bodySizeLimit: "4mb"`.
- Seed data uses `/placeholder/[kind]/[color]` SVGs (no external image hosts).
- Images use plain `<img>` (not `next/image`) to avoid remote-pattern config for Blob URLs; fine for MVP.

## Data model (prisma/schema.prisma)
User, OtpCode, Category (self-relation parent/children, 2 levels used), Product (+ cached ratingAvg/ratingCount, filter attributes color/material/capacity/brand), ProductImage, Review (+ReviewPhoto), CartItem, Address (one per user in practice), Order (+ shipping address snapshot), OrderItem (snapshots).
`DATABASE_URL` = pooled (runtime), `DATABASE_URL_UNPOOLED` = direct (migrations).
Local dev DB is `prisma dev` (PGlite-based); its URLs need `&pgbouncer=true&connection_limit=1` or Prisma hits "prepared statement already exists".

## UI system (brand: navy + gold, since v0.3.0)
- **Palette** in `src/app/globals.css` `@theme`, sampled from the client's store banner (navy wall + gold "TBS" lettering): `navy` #0e2340 (+ `navy-deep`, `navy-soft`), `accent` gold #d9a83e (+ `accent-dark`), `gold-light` (gold text on navy), `gold-ink` #8a6516 (gold text on white; AA-safe), `ink` (body text), `cream` (page bg #f5f6f8, also light text on navy), `sand`, `line`, `muted`, `success`. `brand` is kept as an alias of navy so older `text-brand` classes still work. All text pairs checked ≥ 4.5:1 (WCAG AA).
- **Rule:** gold = the single primary action per screen (`btn-accent`: Buy now, Checkout, Get OTP, Pay). Navy = brand surfaces/links/secondary (`btn-primary`). Don't introduce other CTA colours.
- **Fonts:** Inter (body) + Montserrat 600/700/800 (`font-display`, headings — wide geometric, close to the logo). Defined via `@theme inline` because next/font vars live on `<body>`.
- **Utilities** (`@utility`): `btn`, `btn-primary`, `btn-accent`, `btn-outline`, `input` (h-12, 16px font → no iOS zoom), `label`, `card`, `chip`, `stepper-btn` (40px +/- buttons, used by `AddToCart` and `CartQty`). `.hero-fade` masks the hero photo's edges into the navy panel.
- **Brand assets** (`public/brand/`, generated from the banner with Pillow — see session 2026-12-09-ui-rebrand for the script approach): `logo.webp` (THE BAG STUDIO + TBS, transparent, 640px, ~35 KB), `logo-tagline.webp` (with "The leading bag retail network in Kerala"; not used yet), `hero-bags.webp` (the bags photo from the banner), `icon-192/512.png`. App icons via Next file conventions: `src/app/icon.png`, `apple-icon.png`, `favicon.ico` (TBS on navy). **The logo only works on navy** — gold on white has low contrast and the cut-out has dark edge fringes. A vector logo from the client would replace these.
- **Layout:**
  - `Header` (server): navy bar with `Logo` + `SearchBar` (white field, gold search button); below it `CategoryStrip` (client, pills; highlights current `?category=`; returns null on `/cart`, `/checkout`, `/login`, `/pay` so the purchase flow has no browse links; wrapper uses `empty:hidden`). Sticky on desktop only — on mobile the header scrolls away so the filter bar can be sticky at top-0.
  - `BottomNav` (mobile): gold bar marks the active tab; hidden on `/admin`, `/pay`, `/checkout`.
  - `Footer` (desktop): navy, logo, links incl. /community (Community moved out of the header strip) and /releases.
  - `CheckoutSteps` (`step` 1|2|3): shown on `/cart`, `/checkout`, and inside `DummyGateway` on `/pay`.
  - `ProductCard`: white bordered card; gold "NN% OFF" badge on the image when discount ≥ 5% (then `Price showOff={false}` to avoid showing it twice); "Only N left" under the price; out-of-stock overlay.
  - Mobile sticky action bars (product page `AddToCart`, cart) sit at `bottom: 4rem + safe-area` above the bottom nav.
- Home hero (`src/app/page.tsx`): navy gradient panel + `hero-bags.webp`, copy "Kerala's leading bag retailer / Bags for every journey."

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
