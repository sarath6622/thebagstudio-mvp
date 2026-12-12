# 2026-12-12 · P3.3 CI + dependency hygiene (v0.19.1)

## Asked
"Continue with P3.3." Asked how strict branch protection should be, the owner answered: no GitHub CI (worried about
hitting Actions limits), make all CI run on the local machine; they merge every PR themselves. (Told them standard
runners are free for public repos; the workflow is kept, manual-only, so switching later is uncommenting two triggers.)

## Changed
- `scripts/ci.mjs` + `npm run ci`: full pipeline locally (validate, tsc, eslint --quiet, unit, audit, drift on a fresh
  `prisma dev -n tbs-drift`, test:db, prod E2E). `--quick`, `--pr <n>` (temp worktree + npm ci), `--status <sha>`
  (GitHub commit status `local-ci` via `gh api`).
- `.githooks/pre-push`: runs `npm run ci -- --status <sha>` for pushes to `main`; refuses with uncommitted non-.md files.
  `scripts/install-hooks.mjs` via `"prepare"` sets `core.hooksPath=.githooks` (already set on this machine).
- `.github/workflows/ci.yml`: checks / database (drift + integration, Postgres 17 service) / e2e (prod) jobs; manual only.
- `.github/dependabot.yml`: npm weekly grouped (nextjs, prisma, sentry, minor-and-patch), actions monthly.
- Audit 11 → 0: vitest ^4.1.12; `overrides` for zod (under @vercel/cli-config), deepmerge-ts 8 + effect 3.22.6 (under
  @prisma/config).
- `tsconfig.json`: Next added `.next-e2e/dev/types` (stable from now on).
- Docs: D-075, plan tracker, architecture "Tests and CI", CLAUDE.md (commands, rule 4, current state), release 0.19.1.

## Verified
- `npm run ci` green (~1 min). Hook: blocks a push to main with uncommitted code (exit 1), passes other branches.
- Drift check fails (exit 2) on an unmigrated column.
- Clean copy (no .env, fresh `npm ci`, CI=true) against `postgres:17` in Docker: all GitHub-job steps green; integration
  tests 3× green with real concurrency (first time the race tests ran truly concurrent).

## Open items
- Turn on Dependabot alerts + security updates in the repo settings (done at push time if approved).
- First real use of `npm run ci -- --pr <n>` comes with the first Dependabot PR.
- React Compiler lint warnings (31) still open (D-074). Prisma 7 upgrade would remove two overrides.
- Next: P3.4 staging.
