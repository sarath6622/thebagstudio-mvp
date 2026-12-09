# The Bag Studio — MVP

Mobile-first store for **bags and bottles**: phone + OTP login, Amazon-style filters, reviews with customer photos, a dummy payment gateway, and an admin panel.

**Stack:** Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind CSS v4 · Prisma · PostgreSQL (Neon) · Vercel Blob · Vercel

What changed in each version: see `/releases` in the app (source: `src/data/releases.ts`).

## Quick start

```bash
npm install
cp .env.example .env   # then set AUTH_SECRET
npm run db:local       # start a local Postgres (Prisma dev server, runs in background)
npx prisma migrate deploy
npm run db:seed        # 21 sample products, categories, reviews, admin user
npm run dev            # http://localhost:3000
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
  otp.ts, sms.ts          OTP issue/verify + SMS (console/Twilio/MSG91)
  payments.ts             PaymentGateway interface + DummyGateway     ← plug Razorpay here
  uploads.ts              image storage (Vercel Blob / local disk)
  catalog.ts              search, filters, facets
  cart.ts                 guest + user cart
src/actions/              server actions (auth, cart, reviews, orders, admin)
src/app/                  pages (store, /admin, /pay, /uploads route, /placeholder SVG route)
src/components/           UI
src/data/releases.ts      release notes shown at /releases
docs/context/             architecture, decisions, session logs (project memory)
```

## Deploying to Vercel

1. Import the GitHub repo in Vercel. The `vercel-build` script runs `prisma migrate deploy` on every deploy.
2. **Storage tab → add Neon (Postgres)** and **Blob**. These set `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `BLOB_READ_WRITE_TOKEN` automatically.
3. **Environment variables** (Production):
   - `AUTH_SECRET`: a new random value (`openssl rand -hex 32`). Don't reuse your local one.
   - `ADMIN_PHONES`: your admin number(s).
   - `OTP_DEV_MODE=false`
   - `SMS_PROVIDER=twilio` or `msg91`, plus that provider's keys (see `.env.example`).
4. Seed once (optional): run `npm run db:seed` locally with `DATABASE_URL` pointing at the production DB. It wipes catalog, orders and reviews, so only do this on an empty store.

### SMS for Indian numbers
Carriers require **DLT registration** (sender ID + approved template) before OTP SMS are delivered.
- **MSG91**: create an OTP template containing `##OTP##` in the dashboard and get it DLT-approved. Set `MSG91_API_KEY` and `MSG91_TEMPLATE_ID`.
- **Twilio**: needs a sender registered for India. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (a number or Messaging Service SID `MG…`).

### Still to do before a real launch
- **Payments:** implement `PaymentGateway` in `src/lib/payments.ts` (e.g. Razorpay) and add a webhook route.
- **Rate limiting:** add per-IP limits on OTP requests (e.g. Upstash).

## Working on this repo with Claude
- `CLAUDE.md` and `docs/context/` hold the architecture, the decision log and per-session notes.
- Run `/save-memory` at the end of a session to update them.
- The Playwright MCP (`.mcp.json`) lets Claude test changes in a real browser.

## Scripts

| Command | |
|---|---|
| `npm run dev` | dev server |
| `npm run build && npm start` | production build |
| `npm run db:local` | start local Postgres (background) |
| `npm run db:migrate -- --name x` | create + apply a migration after schema edits |
| `npm run db:deploy` | apply migrations (CI / production) |
| `npm run db:seed` | reset catalog/orders/reviews to sample data |
| `npm run db:studio` | browse the DB |
