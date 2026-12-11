# 2026-12-12 · Smart search, step 1 (v0.16.0, branch `feature/smart-search`)

## Asked
- Set up the project on a fresh clone (done: `npm install`, `.env` from the example with a new `AUTH_SECRET`, `npm run db:local`, `prisma migrate deploy`, seed). `npm run db:seed` fails on a fresh clone because `tsx` doesn't read `.env`; `npx prisma db seed` works. Not fixed yet (offered).
- Docker: explained a setup (Dockerfile, `.dockerignore`, compose with db / migrate / app, `.env.docker`, `output: "standalone"`); **waiting for approval, nothing created**. The `docker` CLI isn't on the user's PATH (Docker Desktop → Settings → Advanced → CLI tools).
- Research how big stores do search and suggestions, then a proposal (no code). Then: "create a new branch and implement this" → step 1 built on `feature/smart-search`. Not committed.

## Research summary (sources in the conversation)
- Documented: Amazon Science papers on query autocomplete (neural retrieval, navigational suggestions such as categories/attributes, "Ghosting", PECOS ~1.25 ms); Amazon item-to-item collaborative filtering (Linden, Smith & York 2003). Flipkart blog "Predicting your next query even before you type!" (2021, personalised "Discover More"), spell correction listed in its query pipeline. Baymard: short suggestion lists, support misspellings, let shoppers copy a suggestion into the box.
- Not public: Amazon's or Flipkart's ranking formulas.

## Plan (4 steps)
1. **Better search** — done here (D-069).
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
- Release 0.16.0, D-069, architecture, CLAUDE.md.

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
