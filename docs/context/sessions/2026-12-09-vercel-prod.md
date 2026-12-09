# Session 2026-12-09 — Vercel readiness, releases page, memory system

## Asked
1. Import `.env` into Vercel (project already imported from GitHub).
2. Install the Playwright MCP to test features live.
3. A "release version" page listing features added / removed / changed.
4. Keep memory files per conversation; a skill that writes everything needed so a fresh session has full context ("why each file is built this way, every connection").

## Decisions taken with the user
- Database/storage: **Neon Postgres + Vercel Blob** (D-012).
- Live login: **real SMS** (D-013) rather than on-screen OTP.

## Done
- Prisma → PostgreSQL with `directUrl`, first migration `prisma/migrations/*_init`. Local dev DB via `npm run db:local` (prisma dev).
- Case-insensitive search (`mode: "insensitive"`).
- `lib/uploads.ts` → Vercel Blob when token present; `lib/compress-image.ts` client compression; server action body limit 4 MB.
- `lib/sms.ts` → console / twilio / msg91 providers; send failures surfaced to user; admin OTP never shown on screen in production; `OTP_DEV_MODE` defaults off.
- Scripts: db:local, db:migrate, db:deploy, db:studio, vercel-build. Version 0.2.0.
- `/releases` page from `src/data/releases.ts`; linked in footer + account page.
- Playwright MCP added at project scope (`.mcp.json`).
- Memory system: `CLAUDE.md`, `docs/context/{architecture,decisions}.md`, `docs/context/sessions/`, skill `.claude/skills/save-memory/`.

## Bugs found / gotchas
- Local `prisma dev` Postgres multiplexes one connection → Prisma error `prepared statement "s0" already exists` (42P05). Fix: local URLs carry `&pgbouncer=true` (disables prepared statements). Not needed for Neon on Vercel.
- Admin OTP is intentionally hidden on screen under `next start` (production mode) — read it from the server console (`[sms:console] OTP for …`) when testing locally in prod mode.
- User added the MSG91 key as `MSG91_API_KEY`; code now reads `MSG91_API_KEY` (falls back to `MSG91_AUTH_KEY`). Key validated against MSG91's balance endpoint (valid; transactional balance was 0).
- Tested on Postgres with a separate `prisma dev -n tbs-test` server: full E2E passes; an 18.8 MB photo uploads as a ~0.9 MB JPEG; search is case-insensitive.

## Vercel setup (done)
- Logged in via device flow; folder linked to Vercel project `thebagstudio-mvp` (`.vercel/`, gitignored). `vercel link` writes `.env.local` (VERCEL_OIDC_TOKEN, BLOB_READ_WRITE_TOKEN) — Next.js gives it priority over `.env`, so **local uploads now go to the real Blob store** too.
- Neon was created outside the Vercel Storage tab; the user put its pooled URL in local `.env` as `NEON_DATABASE_URL` (wrapped in single quotes). Vercel Production vars set by CLI: DATABASE_URL (pooled), DATABASE_URL_UNPOOLED (same host without `-pooler`), AUTH_SECRET (new random, prod-only), ADMIN_PHONES, OTP_DEV_MODE=false, SMS_PROVIDER=msg91, MSG91_API_KEY. Blob store `thebagstudio-photos` (public) created with `vercel blob create-store`, token in all environments.
- Vercel marks these as Sensitive — `vercel env pull` cannot read them back.
- `prisma migrate deploy` applied `20261209031406_init` to Neon.
- Gotcha: when scripting values from `.env`, strip both `'` and `"` quotes (first push sent quoted DB URLs; re-pushed).

## Open items
- MSG91_TEMPLATE_ID + SMS credits → then add MSG91_TEMPLATE_ID to Vercel Production. Until then nobody (incl. admin) can log in on the live site.
- Production DB is empty (no catalog). Options: seed sample catalog, or add products via admin once login works.
- Env vars are Production-only except Blob; Preview deployments would fail at `migrate deploy` (no DATABASE_URL) — add a Neon branch for previews if needed.
