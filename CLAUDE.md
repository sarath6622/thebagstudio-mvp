# The Bag Studio — project guide for Claude

Mobile-first e-commerce store for **bags and bottles** (India, INR, +91 phones).
Next.js 15 App Router + Server Actions · TypeScript · Tailwind v4 · Prisma 6 · PostgreSQL (Neon) · Vercel Blob · deployed on Vercel.
Repo: https://github.com/sarath6622/thebagstudio-mvp (branch `main`).

## Current state (update when it changes)
- QA: https://thebagstudio-mvp.vercel.app (Vercel project `thebagstudio-mvp`, deploys on push to `main`). It is the **QA** environment (Razorpay test mode, test webhook registered); real production is being set up separately (from the week of 2026-12-14). Version in `package.json` / `src/data/releases.ts`.
- **Demo mode is on in production:** login codes are shown on screen and admin logs in with `ADMIN_DEMO_PIN`. Real SMS (MSG91) is **on hold** until client approval and billing; steps are in `docs/context/msg91-dlt-setup.md`.
- Production holds 21 **sample** products (no reviews) for the client demo.
- **v0.7.0 brand look (D-042):** client's TBS logo (yellow #FFE300, transparent, `public/brand/tbs-logo.webp`; source in `docs/brand/`), charcoal + logo yellow, Montserrat headings + Poppins text. Tailwind token names are still `navy`/`accent`/`gold-*` (now charcoal/yellow). See "UI system" in architecture.md.
- **Not ready for real orders yet:** production still uses the built-in test gateway (Razorpay works in test mode locally, v0.8.0; no webhook/refunds yet), and demo-mode OTP lets anyone log in as any number.
- **Production readiness P0 (orders & payments foundation) is done (v0.7.2–v0.7.7):** order state machine, stock held at order time with 15-min expiry, `markOrderPaid()`, money ledger, Razorpay-shaped gateway with signed returns, one order per checkout page. **P1.1–P1.2 done (v0.8.0):** Razorpay Checkout in test mode (`PAYMENT_PROVIDER=razorpay` + keys in `.env.local`; test bank: Netbanking → any bank → Success/Failure; Razorpay rejects fake phones like 9999999999, type a realistic one). **P1.3 done (v0.8.1):** `/api/webhooks/razorpay` (register it in the Razorpay dashboard once a public URL runs Razorpay). **P1.4 done (v0.8.2):** refunds (admin Refund… button, auto on cancel / refused payments, dashboard alert, customer view; not an order status, D-057). **P1.5 done (v0.8.3):** daily payment check (`/admin/payments`, cron 02:30 UTC). **P1 complete.** **P2.1 done (v0.9.0):** sessions in the DB (revocable; "Signed-in devices" + log out everywhere on the account page, D-059). **P2.2 done (v0.10.0):** admin two-step login (authenticator app, per session, 12 h max / 1 h idle), owner manages admins at `/admin/team`, risky actions re-ask the code (D-060). **P2.3 done (v0.11.0):** activity log (`AuditLog`, `audit()` in every admin action + exports + sign-in events; `/admin/activity`, owner only, D-061). **New admin actions must call `audit()`.** **P2.4 done (v0.12.0):** login-code limits (per IP/network, store-wide daily cap `OTP_DAILY_CAP`, Turnstile CAPTCHA when `TURNSTILE_*` keys are set; counters in Postgres `RateLimit`, D-062). **P2.5 done (v0.13.0):** settings check at server start (`src/instrumentation.ts` → `lib/env.ts`); `LAUNCHED=true` refuses demo settings, and owners see "Ready for real customers?" on `/admin/team` (D-063). **P2.6 done (v0.13.1):** every action/route audited; plain arguments go through `parseArgs` (`lib/validate.ts`), middleware is never the guard (D-064). **New actions: check the caller, ownership of every id, and parse every argument.** **P2.7 done (v0.14.0):** security headers + nonce CSP from `lib/csp.ts` via middleware, report-only until `CSP_ENFORCE=true`; violations logged as `[csp]` (D-065). **New third-party hosts go in `lib/csp.ts`.** **P2.8 done (v0.15.0):** every upload is type-checked by its bytes and re-encoded to WebP by sharp (no EXIF/GPS), `/uploads` disk route only without Blob, review photos limited per day (D-067). **P2.9 done (v0.16.0):** limits on orders (plus max 3 unpaid orders holding stock), reviews, PIN lookups, search and exports, all in `lib/limits.ts` (D-069). **P2.10 done (v0.16.1):** India time everywhere, guarded by `timezone-guard.test.ts` (D-070). **P2 complete.** **P3.1 done (v0.17.0):** Sentry (off until `NEXT_PUBLIC_SENTRY_DSN`; setup in `docs/context/monitoring-setup.md`), JSON logs with scrubbing (`lib/log.ts`), owner alerts (`lib/alerts.ts`, optional `ALERT_WEBHOOK_URL`), error pages (D-071). **Log with `log.*`, never `console.*`; call `alert()` for money/login problems; never import `@sentry/nextjs` in client components.** Next is P3.2 (tests).
- **Production readiness work is planned in `docs/context/production-readiness-plan.md`** (orders/payments foundation → Razorpay → auth/security → ops → scale → launch). Work its tracker top to bottom, one item at a time, and tick items off there.
- **Admin (v0.4.0–0.5.0):** its own sidebar shell (no shop header), sortable/filterable tables with bulk actions for orders, products, customers, reviews; dashboard charts; order detail with tracking, notes, history, invoices; reports; CSV exports. Detail pages (product editor, order, customer) use a sticky action bar + two columns (D-032); follow that for new ones. Colour = meaning only (D-039): one data blue, gold for a single highlight, green/amber/red for status. See "Admin" in architecture.md.
- **v0.5.1:** only buyers can review a product (D-036); checkout redesigned with PIN code autofill from India Post via `/api/pincode/[pin]` (D-037, D-038).
- Open items: see the latest file in `docs/context/sessions/` (handoff for P3: `2026-12-12-session-summary-p2.md`).

## Read before editing
Detailed context lives in `docs/context/` — read the relevant parts before changing code:
- `docs/context/architecture.md` — how every module connects, data flow, and *why* each file is built the way it is
- `docs/context/decisions.md` — numbered decision log (D-xxx) with reasons and trade-offs
- `docs/context/sessions/` — one log per working session (what was asked, what changed, open items). Read the latest 1–2.
- `docs/context/msg91-dlt-setup.md` — how to switch from demo OTP to real SMS
- `docs/context/monitoring-setup.md` — turning on Sentry and phone alerts (QA and production)
- `docs/context/production-readiness-plan.md` — the ordered plan (with tracker) for making the store safe for real orders and money

## Commands
- `npm run db:local` — start local Postgres (prisma dev, ports 51213–51215). Needed before `npm run dev`.
- `npm run dev` · `npm run build` · `npm run lint` · `npx tsc --noEmit`
- `npm run db:migrate -- --name <change>` — after editing `prisma/schema.prisma` (creates a migration; commit it)
- **Migrations reach QA/production only through their SQL files** (`vercel-build` runs `prisma migrate deploy`). After writing one, open `migration.sql` and check it has real SQL, not just a comment: v0.8.2's came out empty because the local DB already had the columns, and QA's admin broke (fixed v0.14.0, D-066). To check for drift, replay all migrations into a throwaway DB (`npx prisma dev -n driftcheck -d`, set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to it, `prisma migrate deploy`) and `prisma migrate diff --from-url <it> --to-schema-datamodel prisma/schema.prisma --exit-code` (0 = clean).
- `npm run db:seed` — wipe catalog/orders/reviews and load sample data (keeps users). `SEED_REVIEWS=false` = catalog only (used for production)
- `npm run db:demo` — add a year of **synthetic** orders/customers/reviews (local DB only; refuses non-localhost URLs) so the dashboard and reports have data. Demo rows are tagged (`+9170000…` phones, `TBS-D…` orders); `npm run db:demo -- --clean` removes them. Never run against production.
- Prisma blocks `migrate reset` / `--force-reset` from AI agents; ask the user to run those.

## Standing rules (do these every session)
1. **Release notes:** every user-visible change, removal or fix gets an entry in `src/data/releases.ts` (shown at `/releases`). New version → bump `package.json` `version` to match. Group under Added / Changed / Fixed / Removed, written for shop owners, not developers.
2. **Test live:** use the Playwright MCP (needs a session started after `.mcp.json` was added, with the server approved) (`.mcp.json`) to click through changed flows on a phone-sized viewport (390×844) against `npm run dev`. OTP in dev mode is shown on screen. Admin login: `9999999999` (the owner), then the authenticator code: `npm run admin:code` prints the current one (local DB only; also works on the first-visit setup page once it has been opened). `.playwright-mcp/` must stay gitignored (otherwise Tailwind rebuilds in a loop).
3. **Memory:** when the user runs `/save-memory` (or at the end of a significant session), follow `.claude/skills/save-memory/SKILL.md`.
4. Typecheck + lint before committing. Commit/push only when asked. Pushing `main` deploys to production.
5. The user usually runs `npm run dev` on :3000. Don't run `next build` in the project folder while it's up (it overwrites `.next`); build or test destructively in a scratch copy with its own `prisma dev -n <name>` DB.

## Conventions
- Dates: servers run on UTC. Always format with `timeZone: "Asia/Kolkata"` and count days with `lib/dates.ts`; a test fails otherwise (D-070).
- Prices are **integers in paise** (`₹1 = 100`). Format with `formatINR` from `src/lib/money.ts`.
- Phones stored E.164 (`+91XXXXXXXXXX`); normalise with `normalizePhone`.
- Status/role fields are plain strings (not Prisma enums) — valid values listed in schema comments and `ORDER_STATUS_LABEL`.
- Mutations are Server Actions in `src/actions/*` — every admin action calls `requireAdmin()` itself (middleware is not the only guard).
- Filters are URL-driven (`useFilters` hook) — never keep filter state only in React state.
- Every store route gets a `loading.tsx` skeleton (`Sk`/`CardSk` from `components/Skeleton.tsx`): routes are dynamic, so without one taps give no feedback (D-045). Judge navigation speed on a production build, never on `npm run dev` (it never prefetches).
- No native `<select>` or date inputs: use `Select`, `DatePicker` and `DateRangePicker` from `src/components/ui/` (D-041). Colour carries meaning only (D-039).
- Swappable integrations sit behind interfaces: `src/lib/sms.ts`, `src/lib/payments.ts`, `src/lib/uploads.ts`.
- Brand: yellow `btn-accent` (charcoal text) = the one primary action per screen; charcoal (`navy` tokens) for surfaces/links. Never yellow text on white: use `text-gold-ink`; stars use `star`. The logo image only goes on charcoal.
- Mobile first: design at 390px, then `md:` (except the admin, which is desktop-first tables, D-029). Inputs ≥16px font (no iOS zoom). Mobile has a fixed bottom nav (hidden on /admin and /pay).
