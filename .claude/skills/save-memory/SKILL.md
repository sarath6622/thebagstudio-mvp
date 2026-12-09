---
name: save-memory
description: Save this session's context into the project's memory docs (CLAUDE.md, docs/context/architecture.md, decisions.md, sessions/) so a brand-new conversation can pick up with full knowledge of what was built, why, and how files connect. Use when the user types /save-memory, asks to "save memory/context", or before ending a long session.
---

# Save project memory

Goal: after this runs, a fresh Claude session that reads `CLAUDE.md` (auto-loaded) and the files it points to knows **what exists, why it's built that way, how the pieces connect, and what's still open** — without this conversation.

## Steps

1. **Gather what changed this session.**
   - Re-read the conversation: what the user asked, what they decided (and the options they rejected), what was built, bugs found, anything left unfinished.
   - Run `git status --short` and `git diff --stat HEAD` (and `git log --oneline -10`) to catch every touched file — don't rely on memory alone.

2. **Write the session log** → `docs/context/sessions/YYYY-MM-DD-<short-slug>.md` (today's date; if a log for this session already exists, update it instead of creating another). Sections:
   - `## Asked` — the user's requests in their own terms.
   - `## Decisions taken with the user` — choices + rejected alternatives (link D-xxx).
   - `## Done` — concrete changes, grouped by feature, naming the files.
   - `## Bugs found / gotchas` — symptom → cause → fix.
   - `## Open items` — exact next steps, blockers, things waiting on the user (credentials, approvals).

3. **Update `docs/context/decisions.md`** — append a new `D-xxx` entry for every non-obvious choice made this session (what, why, trade-off). Never rewrite old entries; if a decision was reversed, add a new entry that supersedes it ("Supersedes D-00x").

4. **Update `docs/context/architecture.md`** — for every new or changed file/module: what it does, what calls it / what it calls, and *why* it's shaped that way (constraints, gotchas). Remove descriptions of things that no longer exist. Keep it a map, not a code dump.

5. **Update `CLAUDE.md`** only if commands, conventions, stack, or standing rules changed. Keep it short (it loads every session); details belong in `docs/context/`.

6. **Release notes check** — make sure every user-visible change from this session is in `src/data/releases.ts` and `package.json` `version` matches the top entry. Add them if missing.

7. **Verify** — `npx tsc --noEmit` still passes (releases.ts is code). Then tell the user, in a few lines, which files were updated and the top open items. Don't commit unless asked.

## Style
- Write for a future engineer/Claude with zero context. Concrete file paths, no "as discussed".
- Absolute dates (YYYY-MM-DD), never "today/yesterday".
- Don't paste secrets or `.env` values — name the variable only.
