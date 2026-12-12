# 2026-12-12 · Production readiness P4.1: catalog caching (v0.21.0)

## Asked
- "start p4.1" (plan: `production-readiness-plan.md` → P4.1).

## Decisions taken with the user
- **D-078** Cache the store's *data* with `unstable_cache` + tags. No questions were needed; choices made and
  reported:
  - **Data, not pages.** The proxy's per-request CSP nonce (D-065) and the cookie-reading layout already make every
    page render per request. So the plan's client/streamed split of user-specific parts wasn't done.
  - **`unstable_cache`, not `"use cache"`.** `"use cache"` needs `cacheComponents: true`, a whole-app rendering
    change whose main benefit (static shells) the nonce blocks. `unstable_cache` uses Vercel's shared, tag-aware
    Data Cache.
  - **Two tags, `catalog` and `reviews`**, instead of per-product tags. Admin edits are rare.
  - **Stock from orders isn't invalidated per product.** Card badges and ratings may lag 60 s; the product page reads
    stock live.
  - **`revalidatePath("/", "layout")` replaced** by `refresh()` in customer actions and by order-only paths in
    `markOrderPaid`.

## Done
- **New files:**
  - `src/lib/storefront.ts`: cached queries; `catalogChanged()` / `reviewsChanged()` (`updateTag`); `liveStock()`;
    `browseProducts()` (cached unless there's a search or page > 20).
  - `src/lib/cache-codec.ts`: dates survive the JSON cache.
- **`src/lib/catalog.ts`:** `searchProducts(sp)` became `queryProducts(filters)` (pages call `parseFilters` first).
  `getCategories` stays live, for the admin.
- **Pages now on the cache:**
  - `(home)/page.tsx` and `community/page.tsx`: `force-dynamic` removed. Review photos only for active products, and
    reviewer name only (the home page used to load whole user rows).
  - `products/page.tsx`: the category heading comes from the cached tree.
  - `products/[slug]/page.tsx`: cached product, reviews and related items; live stock, "my review" and "bought it";
    the star filter is clamped to 1–5 so it can't create junk cache keys.
  - `Header.tsx`: cached categories (they were a query on every page).
- **Actions:**
  - `admin.ts`: 8× `catalogChanged()`, plus `reviewsChanged()` in the review actions.
  - `reviews.ts`: `reviewsChanged()`.
  - `cart.ts`, `orders.ts`, `auth.ts`: `refresh()`.
  - `mark-paid.ts`: revalidates `/orders/<id>` and `/orders` only.
- **Tests:**
  - Unit: `cache-codec.test.ts` (4) and `cache-guard.test.ts` (3). The guard fails on `revalidatePath("/", "layout")`,
    on `force-dynamic` in store pages, and on phones or whole user rows in `storefront.ts`.
  - E2E: `e2e/catalog-cache.spec.ts` (a guest's cart badge updates; an admin's price change shows on the product page
    and the list at once).
  - `src/test/db-setup.ts` mocks `updateTag`, `refresh` and `unstable_cache`.
  - `scripts/test-e2e.mjs` clears `.next-e2e/{,dev/}cache/fetch-cache` before each run.
  - `e2e/helpers.ts` `adminLogin` saves the admin session to `e2e/.auth/admin.json` (gitignored) and reuses it within a
    run. A second admin login within 30 s hit the login-code cooldown once two specs used the admin. A file from an
    earlier run fails against the reseeded database and falls back to a full login (checked).
- **Docs:** D-078, architecture.md (Catalog section), plan ticked, CLAUDE.md, release 0.21.0.

## Checked
- `npm run ci` green (12 E2E on a production build), and a second E2E run green (stale saved admin session).
- **Cache in use:** a warmed `.next-e2e` production build restarted with an unreachable database. `/`, `/products`
  and `/products?category=bags` still rendered every product (from the cache); `/api/health` said 503; the product
  page failed, as expected (live stock).
- **Logout on a production build (390×844):** the account tab switches to log-in at once, and `/account` then
  redirects to login.

## Shipped
- Committed as `1a24465` and pushed to `main` on 2026-12-12 (pre-push `npm run ci` green).
- **Staging check:**
  - `/releases` shows 0.21.0.
  - `/`, `/products`, `/products?category=bags`, `/community` and a product page all return 200.
  - `/api/health` returns `{"status":"ok"}`.
  - Warm page times were 0.4–1.4 s, too noisy to measure the cache; load testing is P4.4.

## Bugs found / gotchas
- **`revalidatePath("/", "layout")` empties the data cache.** Every page carries the implicit tag `_N_T_/layout`,
  checked as a soft tag on every `unstable_cache` read. With the old calls, every add-to-cart would have reloaded the
  catalog from the database (a blocking miss).
- **`force-dynamic` turns the cache off.** It sets `fetchCache = force-no-store`, and `unstable_cache` then skips
  the cache.
- **Dates change type.** `unstable_cache` returns the raw value on the first call but JSON-parsed on hits, so a
  `Date` becomes a string (`.toLocaleDateString` would crash on cached reviews).
- **`revalidateTag` is refused during render** and is unreliable in a page's `after()` (the expiry sweep). That's why
  stock isn't invalidated per order.
- **Pre-existing, not fixed (open):** logging out doesn't remove the `__Host-tbs_sid` cookie on production builds.
  `cookies().delete()` sends no `Secure`, and browsers ignore a `__Host-` cookie without it. The session is revoked in
  the database, so the leftover cookie can't sign anyone in, but the proxy skips its quick login redirect. Fix in
  `endSession()` (`lib/auth.ts`): `store.set(SESSION_COOKIE, "", { …same attributes, maxAge: 0 })`.
- **Scratch servers.** A `next start` of `.next-e2e` needs the E2E env (`OTP_DEV_MODE=true`, empty `TURNSTILE_*`,
  `PAYMENT_PROVIDER=dummy`), otherwise login stalls on the CAPTCHA.

## Open items
- Logout cookie bug above (small, separate fix).
- After `db:seed` on a deployed copy, cached rows point at old ids for up to 60 s (categories 1 h): redeploy or wait.
- Still open from earlier:
  - Better Stack monitors (P3.5).
  - Sentry DSN, `ALERT_WEBHOOK_URL`, `CSP_ENFORCE`, Turnstile keys.
  - Live project setup (week of 2026-12-14).

## Next
P4.2 database: pooling + query/index review.
