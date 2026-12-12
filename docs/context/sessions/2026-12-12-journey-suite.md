# 2026-12-12 · Journey suite + issue framework (D-083)

## Asked
Hazeena (collaborator, newer to development) will fix bugs. Build a Playwright foundation that walks every user
journey (admin onboarding a product first) on phone/tablet/desktop, finds layout issues, documents what each user
may do and what each click should do (HTML), and a framework/skill that files GitHub issues with screenshots and
reproduction so her Claude can reproduce and fix them.

## Built
- `e2e/journeys/`: map.ts (roles, permissions, steps), journey.ts (step wrapper, sign-in per role/screen),
  audit.ts (layout/a11y checks), reporter.ts/render.ts/results.ts (journey-report/, fingerprints), known.ts,
  specs 1-guest, 2-story (ADM→BUY→FUL→AFT→MOD), 3-admin-tour, 4-access. `playwright.journeys.config.ts`.
- `scripts/issues.ts` (journeys → issues, manual `file`, screenshots on orphan `issue-assets` branch,
  de-dup/reopen by fingerprint, `--preview`), `scripts/journey-map.ts` → `docs/testing/journey-map.html`.
- Skills `.claude/skills/report-issue`, `.claude/skills/fix-issue`; `.github/ISSUE_TEMPLATE/bug.yml`;
  guide `docs/testing/README.md`. npm: `test:journeys`, `journeys:map`, `journeys:issues`, `issue`.
- Full run: 36 tests, 3 screen sizes, ~2 min, all passing.

## Filed (label `journey`)
#8 admin tables widen the page on phone/tablet (sr-only header label escapes the non-positioned overflow box;
likely `relative` on `Table` in components/admin/table/ui.tsx) · #9 search order ignores match quality (may overlap
PR #7) · #10 footer "What's new" hidden under sticky bars (product/cart/checkout) · #11 /admin/reports 17px overflow ·
#12–#14 unlabelled icon controls (cart photo link, admin order icon link, product gallery thumbnails).

## Notes
- The logout-cookie open item from P4.1 is already fixed in `endSession()` (lib/auth.ts); drop it from open lists.
- Repo is public: issues/screenshots only from local test data.
- Possible earlier finding not filed: `addToCart` caps each add at stock but not the running cart total.

## Open items
- Push the branch / open a PR (not done yet). Hazeena needs the skills on `main` to use `/fix-issue`.
- Production-readiness plan next item unchanged: P5.3 backups + tested restore.
