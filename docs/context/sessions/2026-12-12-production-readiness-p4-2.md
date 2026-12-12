# 2026-12-12 · Production readiness P4.2: database pooling + indexes (v0.21.1)

## Asked
- "how many of these are yet to build according to the plan?" (8 items left: P4.2–P4.4, P5.1–P5.5).
- "start p4.2" (plan: `production-readiness-plan.md` → P4.2).

## Decisions taken with the user
- **D-079**: no questions were needed. Choices made and reported:
  - **Prisma on the `pg` driver adapter + `attachDatabasePool`**, not URL tuning of Prisma's own engine. Neon's and Vercel's
    docs (read 2026-12-12) give this as the setup for Fluid compute. The engine's internal pool can't be attached, so
    idle connections could be left half-open when an instance suspends.
  - **Indexes measured, not guessed:** chosen from every `where` in the code, checked with EXPLAIN ANALYZE on a scratch
    copy grown to 5,000 products / 100,000 orders.
  - **Not done:** a search index (search took 0.4 ms at 5,000 products), a read replica, Prisma Accelerate, and a rewrite
    of the home review-photos query (it's cached). Thresholds are in D-079.
  - **Region advice for the live store:** Neon `aws-ap-southeast-1` (Singapore; Neon has no Mumbai) and Vercel function
    region `sin1`, set in the live project's dashboard (not `vercel.json`, which staging shares).

## Done
- **Packages:** `@prisma/adapter-pg@6.19.3`, `pg`, `@vercel/functions`, `@types/pg` (dev). `npm audit` stays at 0.
- **`src/lib/db-config.ts`** (+ `db-config.test.ts`, 4 tests): `poolConfig(DATABASE_URL)`.
  - Pool max 10, or the URL's `connection_limit` (local `prisma dev` = 1).
  - Idle timeout 5 s; connect timeout 15 s, or `connect_timeout`.
  - Prisma-only parameters dropped.
  - `sslmode=require` becomes `verify-full`; `channel_binding=require` becomes `enableChannelBinding`.
  - No URL: returns defaults instead of throwing, so build-time imports work.
- **`src/lib/db.ts`:** one `pg.Pool` with an `error` listener (`log.warn`), `attachDatabasePool(pool)`, and
  `new PrismaClient({ adapter: new PrismaPg(pool) })`. Scripts keep plain `new PrismaClient()`.
- **`prisma/schema.prisma` + migration `20261212104613_p4_2_indexes`** (nine `CREATE INDEX`):
  - `Order(userId, createdAt)`
  - `OrderItem(orderId)`, `OrderItem(productId)`
  - `ProductImage(productId, sortOrder)`
  - `ReviewPhoto(reviewId)`
  - `Review(userId)`, `Review(createdAt)`
  - `Address(userId)`
  - `User(role, createdAt)`
- **`src/test/fixtures.ts`:** `tablename::text` cast (see gotchas). `scripts/test-db.mjs`: comment on what the URL
  parameters now mean.
- **Docs:** D-079, architecture (Data model → client, raw SQL, indexes), plan (P4.2 ticked, P3.5/P4.1 rows dated, live
  project region), CLAUDE.md, release 0.21.1, `package.json` 0.21.1.

## Checked
- **EXPLAIN ANALYZE on the grown scratch copy:**
  - Before: whole-table scans of 30–40 ms each on "my orders" (orders + items), "has bought", the admin order list's
    items, a customer's spend, "can this product be deleted"; 7 ms for the saved address; 1–2 ms for card images on
    every list; 15 ms for the new-customers count.
  - After: all index scans, under 0.2 ms (new-customers count 0.9 ms).
- **Staging's real Neon pooled URL** (read-only queries from this Mac): works through the pooler with TLS 1.3, verify-full
  and channel binding. About 580 ms per round from India to Ohio, which is why the region matters for the live store.
- `npm run ci` green: 265 unit tests, 19 integration, drift check clean, 12 E2E on a production build (so `pg` works in
  Next's production bundle). No `[db]` or TLS warnings in the E2E server log.

## Bugs found / gotchas
- **Raw SQL `name` columns fail through the adapter:** "Failed to deserialize column of type 'name'" (`pg_tables.tablename`
  in the test fixture). Cast to `::text`.
- **`prisma migrate dev --create-only` failed on a `prisma dev` database** ("relation User already exists", shadow
  database). The migration was made with `prisma migrate diff --from-url <scratch DB at current migrations>
  --to-schema-datamodel prisma/schema.prisma --script` into a hand-made folder. The drift check in CI confirms it matches.
- `db:demo` on the scratch DB failed until `DATABASE_URL` had `connection_limit=1&pgbouncer=true` (the scripts still use
  Prisma's engine). `tsx --env-file=.env` doesn't override exported variables. The demo data was checked to have landed in
  the scratch DB, not the dev DB.

## Open items
- **Your local dev DB doesn't have the new indexes yet:** run `npx prisma migrate deploy`, or they arrive with the next
  `npm run db:migrate`. Nothing breaks without them.
- **Live project setup (week of 2026-12-14):** Neon in Singapore, Vercel Function Region `sin1` (plan P3.4 note, D-079).
- Logout cookie bug (from P4.1, `endSession()` in `lib/auth.ts`).
- Still open: Better Stack monitors; Sentry DSN, `ALERT_WEBHOOK_URL`, `CSP_ENFORCE`, Turnstile keys.

## Next
P4.3 background jobs (or P5.1/P5.2 first: they're launch blockers, P4.3–P4.4 aren't).
