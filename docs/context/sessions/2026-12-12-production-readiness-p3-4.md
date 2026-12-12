# 2026-12-12 · P3.4 Staging (v0.20.0)

## Asked
"Continue with P3.4." Decisions with the owner: **QA becomes staging**; the live store is a separate Vercel + Neon
project deploying the `production` branch. Neon access: a **project-scoped API key** in `.env` (`NEON_API_KEY`).

## Changed
- `src/lib/app-env.ts` (+ test): `APP_ENV` production/staging/preview/local; unset is never production.
- `src/lib/env.ts` (+ tests): errors for unknown `APP_ENV`, `rzp_live_` keys off production, `LAUNCHED=true` off
  production; launch item when not marked production.
- `src/components/EnvBanner.tsx` in the root layout (amber, one line at 390 px); `src/app/robots.ts`; `X-Robots-Tag`
  noindex in `next.config.ts` off production.
- `scripts/promote.mjs` + `npm run promote`; `.githooks/pre-push` checks pushes to `production` (and refuses deleting it).
- `scripts/preview-db.mjs` + `npm run preview-db -- setup|reset|status` (Neon API; works with project-scoped keys).
- Vercel: `APP_ENV=staging` (Production scope), Preview scope: `APP_ENV=preview`, `DATABASE_URL`/`_UNPOOLED` (Neon branch
  `preview`, br-steep-mode-bdfpwr40), `AUTH_SECRET`, `ADMIN_DEMO_PIN` (copy in `.env.local` as `PREVIEW_ADMIN_DEMO_PIN`),
  `OTP_DEV_MODE=true`, `SMS_PROVIDER=console`, `PAYMENT_PROVIDER=dummy`.
- Docs: D-076, plan, architecture (environments, releasing), CLAUDE.md (staging wording, commands), release 0.20.0,
  memory `vercel-is-qa` → staging.

## Verified
- Unit tests (env + app-env), full `npm run ci` green.
- Dev server with `APP_ENV=staging`: banner, `robots.txt` Disallow /, `X-Robots-Tag: noindex`; with `production`: none.
- `promote --dry-run` passes for main's head; refuses a commit without local-ci; hook allows/refuses pushes to
  `production` accordingly.
- `preview-db setup` (branch created, cleaned, 8 Vercel vars) and `reset` (fresh copy) both work.
- Preview deployment from branch `p3-4-staging` (0b3de5f): built on the `preview` DB; via `npx vercel curl`: 200, "Preview"
  banner, `X-Robots-Tag` noindex, robots Disallow /, 21 products. Then main → staging serves 0.20.0 with the staging banner;
  `promote --dry-run` passes. Test branch deleted afterwards.

## Gotchas
- A project-scoped Neon key can't list projects; the script reads the project id from Neon's refusal or `NEON_PROJECT_ID`.
- `next.config.ts` headers are fixed at build time: `APP_ENV` must be set in Vercel before the deploy.
- A grep in this session printed staging's Neon connection string (password) to the local terminal only; rotating the
  Neon role password is optional hygiene (then update Vercel `DATABASE_URL`s and `.env`).

## Open items
- Live project setup (week of 2026-12-14): see the plan's P3.4 "Done" note.
- Next: P3.5 uptime + health.
