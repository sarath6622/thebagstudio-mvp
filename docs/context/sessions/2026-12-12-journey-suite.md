# 2026-12-12 · Journey suite + issue framework (D-083), lock file repair (D-084)

## Asked
- The project is now shared with Hazeena (GitHub `hazeenababu369`), a collaborator newer to development. Use GitHub
  issues so she can pick up bugs and fix them.
- Build a Playwright foundation first: a complete user journey starting with how an admin onboards a new product,
  clicking through the flows on phone, tablet and desktop, finding layout issues; an HTML base of what each user is
  allowed to do and what should happen on each click; re-run it after every change; findings become GitHub issues.
- A custom skill/framework: a recorded issue is posted to GitHub with screenshots and reproduction steps, so
  Hazeena's Claude can reproduce and fix it.
- Then: file the findings, commit on a branch, push + PR, merge.

## Decisions taken with the user
- Build on the existing E2E machinery (own DB `tbs-e2e`, server on :3200) rather than a new setup; the journey
  suite is a survey with its own config, not part of `npm run ci` (D-083).
- Screenshots hosted on an orphan `issue-assets` branch (the `gh` CLI can't attach images). The repo is
  **public**, so issues/screenshots only ever come from local test data (D-083).
- Filing always goes through a dry run and needs the owner's OK (report-issue skill).
- One issue per root cause: the three admin-table overflow findings (plus the TOUR-4 click failure they cause)
  were filed as a single issue (#8) carrying all four fingerprints. TOUR-4 wasn't filed separately.
- Search ordering issue (#9) lowered from the automatic "high" to medium; it may overlap Hazeena's PR #7.
- Lock file: user chose "fix the lock file first, then merge" over "merge now, fix later". The in-place fix
  didn't work, so the lock was regenerated from scratch (D-084).
- Merged PR #15 with a rebase merge (main has a linear history; kept the lock fix as its own commit).

## Done
- **Journey suite** (`e2e/journeys/`, `playwright.journeys.config.ts`): map.ts (roles, permissions, journeys,
  steps; `auto: false` = manual), journey.ts (`j.step` wrapper with runtime-error capture, audit, screenshots;
  `soft` steps; `asCustomer`/`asAdmin`/`adminMenu`), audit.ts (layout/a11y checks), results.ts (fingerprints,
  grouping), reporter.ts + render.ts (`journey-report/index.html`, `results.json`, `shots/`), known.ts, specs
  `1-guest`, `2-story` (ADM→BUY→FUL→AFT→MOD), `3-admin-tour`, `4-access`, fixture photo `fixtures/tote.jpg`.
  Projects: phone 390×844, tablet 768×1024, desktop 1440×900. Full run 36 tests, ~2 min, all passing.
- **Issue framework:** `scripts/issues.ts` (`journeys [--create] [--only] [--min] [--preview]`, `file` for manual
  issues with several `--fingerprint`), `scripts/journey-map.ts` → `docs/testing/journey-map.html`.
- **Skills:** `.claude/skills/report-issue/SKILL.md`, `.claude/skills/fix-issue/SKILL.md`. Issue form
  `.github/ISSUE_TEMPLATE/bug.yml`. Guide `docs/testing/README.md`.
- **Wiring:** npm scripts `test:journeys`, `journeys:map`, `journeys:issues`, `issue`; main E2E config ignores
  `**/journeys/**`; `e2e/helpers.ts` gained `finishLogin`; `e2e/constants.ts` `JOURNEY_PHONES` (cleaned in
  `e2e/setup-db.ts`); `journey-report/` git-ignored.
- **Issues filed:** #8 admin tables widen the page on phone/tablet · #9 search order ignores match quality ·
  #10 footer "What's new" hidden under sticky purchase/checkout bars · #11 `/admin/reports` 17px overflow ·
  #12 cart photo link unlabelled · #13 admin order icon link unlabelled · #14 product gallery thumbnails unlabelled.
- **PR #15** merged (commits `713dbe3` journey suite, `8fcb354` lock file). Staging deploy succeeded,
  `/api/health` 200. No user-visible change, so no release note / version bump.

## Bugs found / gotchas
- **Admin tables (#8):** a `<th><span class="sr-only">…</span></th>` is `position:absolute`; neither `Table`
  (`overflow-x-auto`) nor `TableCard` (`overflow-hidden`) in `src/components/admin/table/ui.tsx` is positioned, so
  the label escapes both and stretches the page 500–650px. Likely fix: `relative` on the `Table` wrapper.
- **Search (#9):** with a query the default sort is still "Featured"; "Mini Pack 12" (mentions "water bottle" in its
  description) ranks above products named "…Bottle…".
- **Lock file:** `npm ci` failed on `main` for every npm version ("Missing: @emnapi/… from lock file"): bundled deps
  of the optional `@tailwindcss/oxide-wasm32-wasi` / `@img/sharp-wasm32`. Fixed by regenerating (D-084).
- `npm run ci -- --pr <n>` right after a push can check the old head (GitHub hadn't updated the PR yet): re-run.
- Journey check pitfalls fixed while building: absolutely positioned descendants escape non-positioned overflow
  boxes (overflow check now follows containing blocks); sticky *headers* aren't "covering" (only bars in the bottom
  half count); the admin drawer must finish sliding away before auditing; tap-target check applies WCAG 2.5.8's
  spacing exception; fingerprints ignore page path when an element is known and strip `aria-label` values.
- **Fingerprints include the message:** re-run the journeys before filing if a check's wording changed, otherwise
  the issue's fingerprint won't match later runs and it gets filed twice.
- The logout-cookie open item from P4.1 is already fixed in `endSession()` (`src/lib/auth.ts`).
- Noticed, not filed: `addToCart` (`src/actions/cart.ts`) caps each add at stock but not the running cart total.

## Open items
- Owner: run `npm install` locally (node_modules still from the old lock); Hazeena pulls `main` and starts with
  `/fix-issue 8` or #10–#14 (`good first issue`); check #9 against PR #7.
- After fixes land: re-run `npm run test:journeys`; filed findings should disappear (closed issues reopen if they return).
- Possible journey additions (map lists them as manual): Razorpay test payment, refunds, delete with step-up code,
  admin log out, another customer's order; the `addToCart` stock-total bug could get a step.
- Production-readiness plan unchanged: next is **P5.3 backups + tested restore**.
