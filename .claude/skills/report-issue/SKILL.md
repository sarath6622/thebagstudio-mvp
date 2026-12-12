---
name: report-issue
description: File a bug as a GitHub issue that another developer (or their Claude) can reproduce and fix without asking: screenshots, exact reproduction steps and command, expected vs actual, where in the code. Use when the user types /report-issue, says "record/log/file/raise this as an issue", or asks to turn journey-suite findings into issues. Also use after `npm run test:journeys` when the user wants its findings filed.
---

# Report an issue

Every issue this project files has the same shape, so whoever picks it up (often Hazeena, with her own Claude and
the `fix-issue` skill) can reproduce it on her machine first time. The script `scripts/issues.ts` does the GitHub
work (screenshots → `issue-assets` branch, labels, de-duplication by fingerprint); this skill gathers the facts.

**The repo is public.** Issues and screenshots are visible to anyone. Only use local test data: the journey suite's
synthetic customers, or `npm run dev` with seed data. Never screenshot staging admin pages, real customers, phone
numbers, addresses, keys or `.env` values. If a screenshot shows any, don't use it.

**Always dry-run first and show the user what will be filed. Filing (`--create`) needs their go-ahead** in this
conversation, every time (it publishes to GitHub).

## A. Findings from the journey suite

1. Make sure there's a fresh run: `npm run test:journeys` (all three screen sizes, ~5–10 min) or a part of it
   (`-- --project=phone`, `-- --grep GST`). The report is `journey-report/index.html`; data in
   `journey-report/results.json`.
2. Look before filing. For each open finding, open its screenshot(s) (Read the PNG) and decide:
   - **Real problem** → file it.
   - **Test is wrong** (selector/expectation): fix the spec or `e2e/journeys/map.ts` instead; don't file.
   - **Accepted on purpose** → add it to `e2e/journeys/known.ts` with a reason a newcomer understands.
   - Many findings with one cause (e.g. 12 small tap targets in the same component): file one, or use
     `--only <fp,…>` to pick.
3. Dry run: `npm run journeys:issues` (add `-- --min medium` to skip low ones). It says which are already filed
   (by fingerprint), which would be reopened, and which are new.
4. Show the user the list (title, severity, labels) and ask. Then `npm run journeys:issues -- --create [--only …]`.
5. Report the issue links.

## B. A bug found by hand (by you or the user)

1. **Reproduce it yourself first**, locally, on the screen size it happens on (Playwright MCP at 390×844 for
   phones, 768×1024 tablet, 1440×900 desktop; see CLAUDE.md "Test live"). If you can't reproduce it, say so and
   don't file.
2. **Take screenshots** of the problem (the Playwright MCP `browser_take_screenshot`, saved under the scratchpad),
   at least one showing the bug and, if useful, one showing the steps before it. Check them for personal data.
3. **Find where it lives**: the page/component file and, if you can tell, the likely cause. Don't fix it
   unless the user asks; the point is to hand it over.
4. **Check it's not already filed**: `gh issue list --state all --search "<keywords>"`.
5. **Write the body** to a file in the scratchpad, using this template exactly (`{{SCREENSHOTS}}` is replaced
   with the uploaded images):

   ```markdown
   ## What's wrong
   <one or two sentences: what the user sees>

   - **Where:** `<url path>` · <screen sizes> · <role: guest/customer/admin>
   - **Found on:** commit `<git rev-parse --short HEAD>`, <date> IST

   ## How to reproduce
   **Automatically:** <if a journey step covers it: `npm run test:journeys -- --project=phone --grep <ID>`; otherwise "not covered yet">

   **By hand:** `npm run db:local`, `npm run dev`, open http://localhost:3000 at <W×H> (DevTools device toolbar), then:
   1. …
   2. …
   3. See: …

   ## Expected
   <what should happen; quote the step in e2e/journeys/map.ts if there is one>

   ## Actual
   <what happens instead; console errors verbatim>

   ## Screenshots
   {{SCREENSHOTS}}

   ## Where to look
   - `src/…` — <why>

   ## Fixing it
   In Claude Code: `/fix-issue <this issue's number>`. Add a journey step (e2e/journeys/) that would catch it again.
   ```
6. **Dry run**, then (after the user agrees) create:
   ```bash
   npm run issue -- --title "[phone] <short, specific title>" --body-file <scratch>/body.md \
     --shot <scratch>/1-before.png --shot <scratch>/2-bug.png \
     --label bug --label "area: store" --label "severity: medium" [--label layout] [--label "good first issue"] \
     --fingerprint manual-<short-slug> --create
   ```
   Labels: `bug`; `area: store` or `area: admin`; `severity: high` (breaks a flow / error), `medium` (clearly
   visible), `low` (polish); `layout` / `accessibility` when they fit; `good first issue` when it's small and
   contained (one component, no money/auth/order logic).
7. **If the bug isn't covered by the journey suite**, suggest adding a step to `e2e/journeys/map.ts` and a spec, so
   the next run catches it automatically.

## Title rules
Specific and short, screen size first when it's layout: `[phone] Footer links hidden under the bottom bar on /cart`,
not `Layout bug`. Say what's wrong, not what to do.
