---
name: fix-issue
description: Pick up a GitHub issue from this repo, reproduce it locally, fix it, prove the fix with the journey suite and open a pull request that closes it. Use when the user types /fix-issue <number>, or asks to work on / fix / pick up issue #N. Made for newcomers: explains each step as it goes.
---

# Fix an issue

You're helping someone, possibly new to this codebase, fix one issue end to end. Explain briefly what you're doing
and why at each step, so they learn the codebase as you go. Ask them before anything outward-facing (pushing,
opening the PR, commenting on the issue).

## 1. Read and claim
- `gh issue view <n> --comments`. Read it whole: What's wrong, How to reproduce, Expected, Screenshots (open the
  image links if you can), Where to look.
- If someone else is already assigned or has said they're on it, stop and tell the user.
- Offer to claim it: `gh issue edit <n> --add-assignee @me` (with their OK).
- Read `CLAUDE.md` and the parts of `docs/context/architecture.md` that touch the files involved. The project
  rules there (mobile first, colour = meaning, inputs ≥16px, `formatINR`, India time…) apply to the fix.

## 2. Set up a branch
- `git status` must be clean (or stash with the user's OK). `git switch main && git pull`.
- `git switch -c fix/<n>-<short-slug>` (e.g. `fix/12-cart-footer-hidden`). Never work on `main`.
- `npm install` if `package-lock.json` changed since their last install.

## 3. Reproduce it first, before changing anything
- If the issue has an automatic command (`npm run test:journeys -- --project=… --grep …`), run it. Then open
  `journey-report/index.html` / `journey-report/results.json` and find the issue's fingerprint (the
  `issue-fingerprint` comment at the end of the issue body). Read the step's screenshot in `journey-report/shots/`.
- Otherwise follow "By hand" with the Playwright MCP at the screen size given (390×844 phone, 768×1024 tablet,
  1440×900 desktop) against `npm run dev` (needs `npm run db:local`). Take a screenshot.
- **Can't reproduce?** Stop and say so: comment on the issue (with the user's OK) with what you tried, the
  commit, and what you saw. Don't guess-fix.

## 4. Fix
- Find the cause, not just the symptom: say in one or two sentences why it happens.
- Make the smallest change that fixes it, in the project's style. Check the same pattern elsewhere (e.g. other pages
  with the same bottom bar) and mention it; fix them too only if they're clearly the same bug.
- Stay away from money, stock, order-state, auth or invoice logic unless the issue is about that; if it is, read the
  decision (D-xxx) in `docs/context/decisions.md` first and add or extend a `*.db.test.ts`.

## 5. Prove it
- Re-run the same reproduction. The finding must be gone (its fingerprint absent from `journey-report/results.json`)
  and the step passed. Run the journey on **all three screen sizes** (`npm run test:journeys -- --grep <JOURNEY>`):
  layout fixes often break another width.
- Look at the after-screenshots yourself.
- If no journey step covers the bug, add one (`e2e/journeys/map.ts` + the spec), so it can't come back silently;
  then `npm run journeys:map` to refresh `docs/testing/journey-map.html`.
- `npx tsc --noEmit`, `npm run lint`, `npm test`.
- User-visible change → an entry in `src/data/releases.ts` under Fixed, written for shop owners (CLAUDE.md rule 1).
  Don't bump the version in a PR; the owner does that when releasing.

## 6. Pull request (with the user's OK)
- Commit: `Fix #<n>: <what changed>` (end with the co-author line from the system instructions, if any).
- `git push -u origin fix/<n>-<slug>` (pushing a branch doesn't deploy; only `main` does).
- `gh pr create --base main --title "Fix #<n>: …" --body …` with: what was wrong and why, what changed,
  before/after screenshots (link the journey ones or describe), how it was verified (commands + results), and
  `Closes #<n>`.
- The owner reviews and merges; don't merge it yourself. Tell the user the PR link and what happens next.
