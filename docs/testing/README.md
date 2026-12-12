# Testing the store's journeys, and turning problems into issues

This is how we find bugs (especially layout bugs on phones and tablets), record them as GitHub issues anyone can
reproduce, and fix them. Open **[journey-map.html](journey-map.html)** in a browser first: it lists the four kinds of
user (guest, customer, admin, owner), what each may do, and what should happen at every step.

## The loop

```
  run the journeys ──► read the report ──► file issues ──► pick one ──► fix + re-run ──► PR closes the issue
  npm run test:journeys   journey-report/     /report-issue    /fix-issue <n>
```

1. **Run** `npm run test:journeys` (5–10 min). It starts its own database and server on port 3200 (your
   `npm run dev` on :3000 is untouched), then walks every journey on a **phone (390×844), tablet (768×1024) and
   desktop (1440×900)**: an admin adds a product, a customer finds it, logs in, pays; the admin ships it; the
   customer reviews it; the admin hides the review and the product; every admin page; who's refused where.
   - One screen size: `npm run test:journeys -- --project=phone`. One journey: `-- --grep ADM`. Watch it:
     `-- --headed`.
2. **Read** `journey-report/index.html`: findings on top, then every step with ✓/✗ and its screenshot per
   screen size. After every step the page is also checked for: sideways scrolling, buttons hidden under the
   bottom bar, text spilling out of buttons, broken images, tap targets under 24px, inputs under 16px (iPhone zoom),
   controls with no label, console errors, crashes, 5xx responses.
3. **File** with Claude: `/report-issue` (or `npm run journeys:issues` for a dry run, `-- --create` to file).
   Each issue gets screenshots, the exact command to reproduce, steps by hand, what should happen, labels, and a
   hidden fingerprint so the same problem is never filed twice (it's reopened if it comes back after being closed).
   Bugs found by hand go through the same skill.
4. **Fix** with Claude: `/fix-issue <number>`. It reproduces the issue first, fixes it on a branch, re-runs the
   journey on all three screen sizes, and opens a PR with `Closes #<n>`. The owner reviews and merges.
5. **Re-run** after every change: a finding that's fixed disappears from the report.

## Where things are

| File | What it is |
|---|---|
| `e2e/journeys/map.ts` | **The source of truth**: roles, permissions, journeys and steps (what you do / what should happen). Steps marked `auto: false` aren't automated yet. |
| `e2e/journeys/*.spec.ts` | The journeys. Every action is wrapped in `j.step("ID", …)` with an id from the map. |
| `e2e/journeys/journey.ts` | The step wrapper (screenshots, error capture, checks) and sign-in helpers for each role. |
| `e2e/journeys/audit.ts` | The layout / accessibility checks run after every step. |
| `e2e/journeys/known.ts` | Findings accepted on purpose, with the reason. |
| `e2e/journeys/reporter.ts`, `render.ts`, `results.ts` | Build `journey-report/` and group findings by fingerprint. |
| `playwright.journeys.config.ts` | Screen sizes and timeouts. |
| `scripts/issues.ts` | Files issues (screenshots go to the `issue-assets` branch). |
| `.claude/skills/report-issue`, `.claude/skills/fix-issue` | The Claude skills for filing and fixing. |
| `docs/testing/journey-map.html` | The map as a page; refresh with `npm run journeys:map` after editing map.ts. |

## Adding a journey or step

1. Add the step to `e2e/journeys/map.ts` (id, title, what you do, what should happen).
2. Implement it in a spec with `await j.step("ID", async () => { … })`. Prefer what a person sees: `getByRole`,
   `getByLabel`, visible text. The store renders some buttons twice (desktop column + phone bar): wrap those in
   `visible(...)` from `e2e/helpers.ts`.
3. A check whose failure shouldn't stop the rest of the journey (e.g. result order): `{ soft: true }`.
4. `npm run journeys:map` and commit the map page with the change.

## Good to know

- **The repo is public**: issues and their screenshots are visible to anyone. The journeys use synthetic test
  customers on a throwaway local database; never file screenshots from staging or of real people.
- The journey suite is a survey, not a gate: `npm run ci` doesn't run it, and findings don't block a push. The
  pass/fail E2E tests in `e2e/*.spec.ts` (`npm run test:e2e`) are the gate.
- Login codes are rate-limited, so each role signs in once per screen size and later tests reuse the session
  (`e2e/.auth/`, git-ignored).
- The checks are heuristics. If one is wrong for a page, fix the check in `audit.ts` or accept the finding in
  `known.ts`; don't file it.
