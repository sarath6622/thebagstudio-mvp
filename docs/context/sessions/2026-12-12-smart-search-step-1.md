# 2026-12-12 · Smart search, step 1 (v0.16.0, branch `feature/smart-search`)

> **Renumbered a third time (owner's merge, after `main` reached v0.23.0 / D-082 with P5.2 GST invoices):** step 1 = **v0.24.0 / D-083**, step 2 = **v0.25.0 / D-084**, step 3 = **v0.26.0 / D-085**, Docker = **D-086**. Code, schema and docs comments were updated; migration names were left as they are (Prisma applies them after `20261212140000_gst_invoices` on databases that already have it, and the tables don't overlap), so no local DB fix is needed this time.
>
> **Renumbered again (second merge, after `main` reached v0.22.0 / D-081):** step 1 = **v0.23.0 / D-082**, step 2 = **v0.24.0 / D-083**, step 3 = **v0.25.0 / D-084**, Docker = **D-085**. Numbers further down are from before.
>
> **Renumbered at merge:** this branch was merged with `origin/main` (v0.16.0–v0.21.0 there: P2.9–P4.1). Step 1 shipped as **v0.22.0 / D-082**, step 2 as **v0.23.0 / D-083**; older numbers below were the branch's. `searchProducts(sp)` is now `queryProducts(parseFilters(sp))`, searches skip the store cache, and the home Bestsellers rail is built inside the cached `getHomeProducts`.

## Asked
- Set up the project on a fresh clone (done: `npm install`, `.env` from the example with a new `AUTH_SECRET`, `npm run db:local`, `prisma migrate deploy`, seed). `npm run db:seed` failed on a fresh clone because `tsx` doesn't read `.env`; fixed later in the session: the script runs `tsx --env-file-if-exists=.env` (a `DATABASE_URL` set in the shell still wins, so seeding production the documented way is unchanged).
- Docker: explained a setup (Dockerfile, `.dockerignore`, compose with db / migrate / app, `.env.docker`, `output: "standalone"`); **waiting for approval, nothing created**. The `docker` CLI isn't on the user's PATH (Docker Desktop → Settings → Advanced → CLI tools).
- Research how big stores do search and suggestions, then a proposal (no code). Then: "create a new branch and implement this" → step 1 built on `feature/smart-search`. Not committed.

## Research summary (sources in the conversation)
- Documented: Amazon Science papers on query autocomplete (neural retrieval, navigational suggestions such as categories/attributes, "Ghosting", PECOS ~1.25 ms); Amazon item-to-item collaborative filtering (Linden, Smith & York 2003). Flipkart blog "Predicting your next query even before you type!" (2021, personalised "Discover More"), spell correction listed in its query pipeline. Baymard: short suggestion lists, support misspellings, let shoppers copy a suggestion into the box.
- Not public: Amazon's or Flipkart's ranking formulas.

## Plan (4 steps)
1. **Better search** — done here (D-082).
2. **Popularity:** `SearchEvent` (normalised query, user/anon id, result count, clicked product, time), `PopularQuery` and `ProductStats` rebuilt by cron; popular/trending searches (min distinct users, only queries with results, blocklist), real bestsellers from PAID/SHIPPED/DELIVERED orders (excluding `TBS-D` demo orders; the home "Bestsellers" rail shows `featured` today), popular per category, admin search report (top / no-result / no-click searches), admin-editable synonyms and pinned "popular searches" for the cold start. New admin actions must call `audit()`.
3. **Personal:** recent searches (device-only for guests, account for logged-in), `ProductView` + recently viewed, gentle re-ranking by category/colour affinity, frequently bought together (co-purchase counts with a popularity correction, shop-picked pairs until there's data), similar products (category, attributes, ±30% price, in stock). DPDP Act: say so, let customers clear history, ~90-day retention, admins see aggregates only.
4. **Only if needed:** indexed search column or Meilisearch/Typesense behind `lib/search.ts`; learning to rank; embeddings (`pgvector` is available locally).

## Changed (step 1)
- `lib/search-text.ts` (+ 24 tests): normalisation, units, stop words, edit distance, `correctWord`, `understandQuery`, `toTsQuery`, phrase building/matching.
- `src/data/search-synonyms.ts`: synonym list.
- `lib/search.ts`: vocabulary/phrases/categories cache (2 min), `matchProducts` (one SQL query, scores; OR retry), `suggest`.
- `lib/catalog.ts`: search via `matchProducts`; relevance sort by score when searching; `exact=1`; returns `search`.
- `app/api/search/suggest/route.ts`: public JSON, cached, rate-limited.
- `components/SearchBar.tsx`: `useSearchBox` + `SuggestionList` (combobox) for desktop and phone.
- Results page: "Showing results for … / Search instead for …", "match some of the words" note, search-specific empty state; sort label "Best match" while searching; the search chip also clears `exact`.
- Release 0.16.0, D-082, architecture, CLAUDE.md.

## Verified
- `tsc`, lint, unit tests (see below).
- API: "cop", "copr botl" (→ copper bottle), "bott", "bagpack", "water bottle", "1 litre", "lether tote", "black", "zzzz"; 200-char query → 400.
- Results pages: correction notice, `exact=1`, relaxed OR ("umbrella bottle"), no results, "bottles", "1 litre bottle".
- Playwright 390×844 (dev server): phone search row → suggestions for "copr botl"; arrow keys + Enter → product page; tap a suggested search → results; ↖ fills "beige tote " and keeps focus; results page with correction. 1280 px: desktop dropdown; Escape closes the list and keeps the text (bug found and fixed: the search field cleared itself). No console errors (one hydration warning was caused by Playwright's screenshot during page load; not reproducible).
- Timing (dev): suggest API ~35 ms; the SQL ~0.5 ms on 21 products.
- Not done: production build check (`next build` in a scratch copy), QA deploy.

## Next
- User to review the branch; commit/push only when asked.
- Step 2 when approved.

---

# Step 2 · Popularity (v0.17.0, same branch, D-083)

## Asked
- "now proceed with the second step". Step 1 was committed as `248fd67` (author hazeena <hazeena545@gmail.com>, set for this repo only).

## Changed
- Schema + migration `20261212010000_search_events`: `SearchEvent`, `SearchTerm` (generated against a replayed throwaway DB; real SQL; drift check exit 0).
- `lib/search-popularity.ts` (+ tests), `lib/search-log.ts`, `app/api/search/log/route.ts`, `components/SearchLog.tsx`.
- `lib/search.ts`: shop synonyms, popular searches first in suggestions, `suggestEmpty`, `refreshSearchCaches`. `lib/search-text.ts`: `mergeSynonyms`, synonyms parameter, `Object.hasOwn` fix.
- `SearchBar`: empty-box Trending / Popular searches, section headings, product picks logged.
- "Bestselling" sort (`catalog.ts`, `SortSelect`); home Bestsellers rail from sales.
- Admin: `/admin/search`, `actions/search.ts`, `components/admin/SearchTerms.tsx`, sidebar link, audit area "Search words".
- Cron: search rows pruned after 90 days. `db:demo`: 60 days of tagged searches incl. a "weekender bag" trend.
- Release 0.17.0, D-083, architecture, CLAUDE.md.

## Notes
- After the migration the user's running `npm run dev` kept the old Prisma client (cached on `globalThis` in dev) and search requests returned 500 until it was restarted. After any schema change: restart the dev server.

## Verified (step 2, after the dev server restart)
- API: empty box → Trending ["weekender bag", …] + Popular; typing puts other shoppers' searches first; "trolley" → weekender/duffel via synonyms.
- Log endpoint (curl): server-counted results (a fake `results: 999` ignored; "lether tote" → 1, corrected "leather tote"); repeat within 30 min → same id; a stranger's click refused; phone-number search not logged; bad body 400; `tbs_vid` httpOnly.
- Browser 390×844: empty-box Trending/Popular; tap trending → results logged; open a product → click logged; first-time visitor (cookies cleared) → exactly 1 row; product picked from suggestions → `source: suggest` row with the click.
- Bestselling sort and home row match units sold (30 days); Bestselling within Bottles.
- Admin 1280 px (owner, first-time two-step setup): report (761 demo searches, tabs, pills), Hide "gym bag" → gone from Trending; Pin "School Backpack" → saved as "school backpack", first in Popular; synonym wallet → sling → "wallet" finds both slings; two-word synonym refused with a message; three entries in Activity log (area "Search words"); removal works.
- Fixed while testing: popular searches showed the misspelling "bagpack" → `canonicalQuery` (spelling fixed, misspelling-synonyms replaced, duplicates merged); a first-time visitor's search was logged twice (dev double effects before the cookie existed) → `logOnce` per page session; home Bestsellers tie-break now matches the sort.
- Cleanup: test searches deleted (1,441 tagged demo searches kept; `npm run db:demo -- --clean` removes them), test search words removed, owner's two-step setup reset, test browser signed out.

---

# Merge with origin/main + Step 3 · Personal (v0.24.0, D-084)

## Asked
- Git: "yes go ahead with steps 1-3" → Step 2 committed (`32d7ff5`), backup branch `backup/smart-search-before-merge`, `git merge origin/main` stopped on 9 conflicts, shown to the user; "yes go ahead and resolve them" → resolved (see the note at the top), `npm run ci` green (needed `npx playwright install chromium` once), committed as `7bdd60f` ("yes commit the merge"). Nothing pushed: pushing needs `sarath6622` to add the user as a collaborator.
- "now proceed with step 3" → personal search, below.

## Changed (step 3)
- Schema + migration `20261212020000_product_views`: `ProductView`, index `SearchEvent(userId, createdAt)` (generated against a replayed throwaway DB; real SQL; drift exit 0).
- `lib/visitor.ts` (cookie helper, search-log route uses it), `lib/history.ts`, `lib/recommend.ts` (+ 8 unit tests), `lib/history.db.test.ts` (7 Postgres tests: whose rows, 90 days, forgetting anonymises, views, affinity, bought together).
- `api/views`, `api/search/recent`, `actions/history.ts`; limits `views`, `history`.
- `SearchBar`: Recent searches section (Clock icon, ×, Clear), deduped against trending/popular.
- `ViewLog`, `RecentlyViewed`, `ProductRail` (moved out of the home page). Home: Recently viewed under the categories. Product page: Frequently bought together, Similar products (was "You may also like"), Recently viewed.
- `catalog.ts` `queryProducts(f, affinity)`; `storefront.ts` `browseProducts(f, affinity)`, `getRelatedProducts` → similarity ranking, `getBoughtTogether`.
- Account: "Search & browsing history" with counts and Clear. Cron prunes views.
- Release 0.24.0, D-084, architecture, CLAUDE.md.

## Verified
- tsc, lint, unit + DB tests.
- curl: `/api/views` 204 / bad body 400; `/api/search/recent` is `private, no-store`, empty without the cookie.
- Browser 390×844: three product pages → Recently viewed on home (newest first, Clear) and on product pages (without the current one); Similar (steel bottle → insulated steel bottles first) and Bought together shown; Recent searches in the empty box, × removes on the server without closing the list; signed-in test customer → account history counts, both Clear buttons work.
- Personal ranking: "bag" for a new visitor vs a visitor who viewed two totes → the totes move to 1–2, the rest keeps its order; price sort unaffected.
- Tuned while testing: similar products put a leather messenger above a tote for a leather tote → same category now outweighs price + colour + material; out of stock always last.
- Cleanup: test customer, test searches and views deleted (1,441 demo searches kept).

## Open
- Shop-picked "goes well with" pairs (for products without sales yet) not built.
- "bagpak" (two typos from backpack) finds nothing: spelling allowance for 6-letter words is 1.
- ~~Privacy notice (P5.1) must mention search and browsing history.~~ Done at the second merge. ~~Docker setup awaiting approval.~~ Built (now D-086).

## Afterwards
- Step 4 skipped at the user's request (search is instant at this size; options stay in the plan above).
- `db:seed` fixed (see Asked, step 1). Checked: reads `.env`; shell variables win; no `.env` → no error; full seed run against a throwaway database.
- Docker setup built ("go ahead with the docker setup"; D-085, guide `docs/context/docker.md`): `Dockerfile` (tools + runner), `compose.yaml` (db, migrate, app), `.env.docker.example` (+ local `.env.docker` with a random AUTH_SECRET, gitignored), `.dockerignore`, standalone output behind `DOCKER_BUILD=1`, `.gitignore` exception for the example. Verified with Docker 29 / Compose v5: images build (app 572 MB), migrations apply, seed, `/api/health` healthy, sign-in on http://localhost works, recently viewed works, uploads volume writable by `node`, data survives `down`/`up`. Containers left stopped (port 3000 free for `npm run dev`).

# Second merge (main → v0.22.0) for PR #7

## Asked
- PR #7 (https://github.com/sarath6622/thebagstudio-mvp/pull/7, from `hazeenababu369:feature/smart-search`) showed conflicts: `main` gained v0.21.1 (P4.2: pg driver adapter, FK indexes, D-079) and v0.22.0 (P5.1: policy pages, consent at login, download/delete my data, D-081). "yes go ahead" with the plan.

## Done
- Backup `backup/smart-search-before-merge-2` (= `7c37655`), merged `origin/main`; 7 conflicts resolved (account page keeps both sections, cron prunes both, releases/decisions/CLAUDE.md renumbered: ours v0.23–0.25, D-082–D-085).
- **Owner's lock file failed `npm ci` on npm 11.17** (3 missing `@emnapi/*` entries, not caused by us). Fixed by adding only those 3 entries (+33 lines); npm 11's flag reformatting left out.
- Joined our history to P5.1: export, deletion, privacy notice rows + retention, `POLICY_VERSION` 2026-12-12.2, `policy.retention.historyDays`. 2 new DB tests.
- Migrations renamed to run after main's; `product_views` regenerated with `@@index([productId])` (D-079); drift exit 0 on a replayed throwaway DB.
- **Local DB fix** (for anyone who ran the branch before): `UPDATE "_prisma_migrations" SET migration_name='20261212120000_search_events' WHERE migration_name='20261212010000_search_events'; DELETE FROM "_prisma_migrations" WHERE migration_name='20261212020000_product_views'; DROP TABLE "ProductView"; DROP INDEX "SearchEvent_userId_createdAt_idx";` then `prisma migrate deploy`. (First attempt: `prisma db execute` without `--url` did nothing, so deploy tried `search_events` again and failed with 0 steps; the failed row was deleted and the fix rerun.) Test DBs `tbs-test`/`tbs-e2e` removed so the scripts recreate them.

## Owner's review on PR #7 (8 comments)
1. Version/decision clash → the merge above (merge, not rebase: no force-push).
2. Download/delete missed our tables → fixed above.
3. Shared phone: a guest's view bumped the signed-out customer's row → `ProductView.id` = `viewKey(visitor, user, product)` hash, `@@unique` replaced by `@@index([visitorId, productId])`; test with the owner's example.
4. Privacy notice / `POLICY_VERSION` → fixed above.
5. Phone numbers with separators were logged ("98 7654 3210") → `isLoggableQuery` ignores spaces/dots/dashes/slashes between digits; tests.
6. `SearchLog`'s `sent` map never expired → entries last 30 min (the server's repeat window).
7. Forgotten searches shared one random id → `anonymiseSearches` gives each row its own; test.
8. Cached bought-together/similar could show sold-out items → live stock on the product page (`withLiveStock`); test.
- `product_views` migration edited (plain index instead of the unique one); drift 0 on a replayed DB. Local DB: the views table was empty, so its migration row was deleted, `ProductView` and `SearchEvent_userId_createdAt_idx` dropped, and `migrate deploy` reran it (anyone else who ran the branch: same three statements).

## Committed and pushed
- `e83e4e5` (merge + review fixes) pushed to the fork `hazeenababu369/thebagstudio-mvp` `feature/smart-search` ("yes commit and push it"); PR #7 updated. `npm run ci` green before the push (the pre-push hook only guards `main`).
- The user posted a reply comment on PR #7 covering all 8 points, the lock-file fix and the migration-rename note.
- Old commit messages keep pre-renumber versions (v0.16.0/v0.17.0, Docker "D-082"); left as is (rewording needs a force-push).

## Owner merged main into the branch (2026-12-12)
- sarath6622 pushed `63c4156` to the fork branch: merged `main` v0.23.0 (P5.2 GST invoices, D-082) and renumbered ours to v0.24/0.25/0.26, D-083–D-086 (note at the top of this file). Pulled locally with `--ff-only`; the save-memory notes were re-applied on top. `main` has 2 newer commits not yet in the branch (`713dbe3` journey suite + GitHub issue framework, `8fcb354` regenerated package-lock).

## Open items (as of 2026-12-12)
- **Waiting on the owner (sarath6622):** re-review of PR #7, and "Authorize" on the Vercel bot comment — the red ✗ on `7c37655`/`e83e4e5` is Vercel "Authorization required to deploy" (fork PRs), not a code failure. Then merge to `main` (deploys staging).
- PR title still says "v0.22–0.24"; after the owner's renumber it should read "v0.24–0.26".
- If the owner leaves more comments, fix on `feature/smart-search` and push to the `fork` remote again (no force-push).
- After merge: anyone whose DB ran the old migration names needs the fix SQL above; staging/production never had them.
- Backups `backup/smart-search-before-merge` and `-2` (local only) can be deleted once PR #7 is merged.
- No `gh` CLI on this machine; public status checks can be read with `curl https://api.github.com/repos/sarath6622/thebagstudio-mvp/commits/<sha>/status`.
