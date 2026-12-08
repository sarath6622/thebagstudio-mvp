# The Bag Studio — MVP

Mobile-first store for **bags and bottles**: phone + OTP login, Amazon-style filters, reviews with customer photos, a dummy payment gateway, and an admin panel.

**Stack:** Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind CSS v4 · Prisma · SQLite (swap to Postgres for production)

## Quick start

```bash
npm install
npm run db:push     # create the SQLite database
npm run db:seed     # 21 sample products, categories, reviews, admin user
npm run dev         # http://localhost:3000
```

### Logging in
- Enter any valid Indian mobile number (starts with 6–9, 10 digits).
- In dev mode (`OTP_DEV_MODE="true"`) **no SMS is sent**: the OTP appears on screen (tap it to fill it in) and is printed in the server console.
- **Admin:** log in with `9999999999` (set by `ADMIN_PHONES` in `.env`, comma-separated). Any number listed there gets the admin role on login.

## Features

| Area | What's there |
|---|---|
| **Auth** | Phone → 6-digit OTP → logged in. New users are asked their name. OTPs are hashed, expire after 5 min, allow 5 attempts, 30s resend cooldown, max 5 per 15 min. Sessions are signed JWT cookies valid for 30 days. Supports SMS autofill (`autocomplete="one-time-code"`) and auto-submits at 6 digits. |
| **Catalog** | Categories with sub-categories (Bags → Backpacks, Totes…; Bottles → Steel, Copper, Sippers). Product gallery you can swipe on mobile, stock badges, MRP/discount display. |
| **Filters** | Category, customer rating (4★ & up…), price buckets plus custom min/max, brand, colour swatches, material, capacity, in-stock only. Facet counts, removable filter chips, 5 sort orders, pagination, search. All state lives in the URL, so it can be shared and works with the back button. On mobile, filters open in a bottom sheet. |
| **Reviews & photos** | 1–5★ reviews with a headline, text and up to 5 photos. "Verified Purchase" badge if the reviewer bought the item. One review per user per product (editable). Rating histogram, and you can filter reviews by star or "with photos". Photo lightbox. A **Community** page (`/community`) shows every customer photo. |
| **Cart** | Works for guests (cookie) and merges into the account on login. Shows how much more is needed for free shipping (₹999+). |
| **Checkout & payment** | Address form (saved for next time) → order created → **dummy gateway** with UPI / Card / Net banking / COD. Includes "Simulate a failed payment". Stock is decremented in a transaction only once payment succeeds. Failed or unpaid orders can be retried or cancelled. |
| **Orders** | Order history, status tracker (Confirmed → Shipped → Delivered), "Write a review" links. |
| **Admin** (`/admin`) | Dashboard (revenue, orders to ship, low stock, recent orders). Products: create/edit with multi-image upload, attributes that feed the filters, featured/visible toggles. Categories (with images). Orders: filter by status and change it (cancelling a paid order returns stock). Reviews: hide/show/delete moderation. |
| **Mobile UX** | Bottom tab bar, sticky "Add to cart / Buy now" bar, sticky Filters/Sort bar, safe-area insets for iPhone, 16px inputs (no iOS zoom), numeric keypads for phone/OTP/PIN. |

## Project layout

```
prisma/schema.prisma      data model
prisma/seed.ts            sample data
src/middleware.ts         route protection (/admin, /account, /orders, /checkout, /pay)
src/lib/
  auth.ts, session.ts     JWT session cookie
  otp.ts, sms.ts          OTP issue/verify + SMS provider interface   ← plug real SMS here
  payments.ts             PaymentGateway interface + DummyGateway     ← plug Razorpay here
  uploads.ts              image storage (local disk)                  ← plug S3/Cloudinary here
  catalog.ts              search, filters, facets
  cart.ts                 guest + user cart
src/actions/              server actions (auth, cart, reviews, orders, admin)
src/app/                  pages (store, /admin, /pay, /uploads route, /placeholder SVG route)
src/components/           UI
```

## Going to production: what to swap

1. **SMS OTP.** Implement `SmsProvider.sendOtp` in `src/lib/sms.ts` (MSG91, Twilio, AWS SNS…) and set `OTP_DEV_MODE="false"`. Indian DLT template registration is required for SMS OTPs.
2. **Payments.** Implement `PaymentGateway` in `src/lib/payments.ts`. For Razorpay: `createSession` creates a Razorpay order; replace `/pay/[orderId]` with Razorpay Checkout; `verify` checks the signature. Also add a webhook route that calls the same success logic as `completePayment` in `src/actions/orders.ts`.
3. **Database.** In `schema.prisma` set `provider = "postgresql"`, point `DATABASE_URL` at Postgres (Neon, Supabase, RDS), then run `npx prisma migrate dev`.
4. **Images.** Uploads go to `./uploads` on local disk. That doesn't persist on serverless hosts, so replace `saveImages` in `src/lib/uploads.ts` with S3, R2 or Cloudinary.
5. **Secrets.** Generate a new long random `AUTH_SECRET`.
6. **Rate limiting.** OTP limits are per phone number. Add per-IP limits (e.g. Upstash) before launch.

## Scripts

| Command | |
|---|---|
| `npm run dev` | dev server |
| `npm run build && npm start` | production build |
| `npm run db:push` | sync schema to DB |
| `npm run db:seed` | reset catalog/orders/reviews to sample data |
| `npm run db:reset` | drop & recreate DB, then seed |
