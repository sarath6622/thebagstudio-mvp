# Session 2026-12-09: Vercel production, releases page, memory system, demo mode

Commits: `9718f0d` (v0.2.0), `e9403dc` (v0.2.1), `b33f3f8` (docs + seed flag). Live: https://thebagstudio-mvp.vercel.app

## Asked
1. The user had already imported the GitHub repo into Vercel and asked to import the `.env` into Vercel.
2. Install the Playwright MCP so features are tested live in a browser.
3. A "release version" page listing what was added, changed and removed per version.
4. Keep memory files per conversation, plus a skill that writes everything needed so a fresh session has full context: why each file is built that way and how files connect.
5. Later: pause real SMS ("keep it on hold until the project is approved and billing is done") and use a dummy OTP on the live site so the user can **demo to their client**. Then save everything to memory.
6. The user asked how to fill in MSG91's "Create Template" dialog. Answer: it needs DLT registration first, which only the user can do with business documents. The walkthrough is now `docs/context/msg91-dlt-setup.md`.
7. Load the sample products onto the live site (no fake reviews) and commit the docs.

## Decisions taken with the user
- Database and storage: **Neon Postgres + Vercel Blob** (D-012). Rejected: keeping SQLite, which can't work on Vercel.
- Live login: first chose **real SMS via MSG91** (D-013). Rejected: on-screen OTP for everyone, which would let anyone log in as admin.
- Then **paused real SMS** and switched the live site to **demo mode with a private admin PIN** (D-017), until client approval, billing and DLT registration.
- Live catalog: **21 sample products, no reviews** (D-020). Rejected: sample reviews on the live site, which would look like real customer reviews.
- Memory lives in the repo (D-016). The skill is named `save-memory` because `/memory` is a built-in Claude Code command.

## Done
**Postgres (Neon)**
- `prisma/schema.prisma`: provider `postgresql`, `url = DATABASE_URL` (pooled), `directUrl = DATABASE_URL_UNPOOLED`.
- First migration: `prisma/migrations/20261209031406_init`.
- `package.json` scripts: `db:local` (prisma dev), `db:migrate`, `db:deploy`, `db:seed`, `db:studio`, and `vercel-build` (`prisma generate && prisma migrate deploy && next build`). Removed: `db:push`, `db:reset`, `setup`.
- `src/lib/catalog.ts` and `src/app/admin/products/page.tsx`: search uses `mode: "insensitive"`.

**Uploads**
- `src/lib/uploads.ts`: uses Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise `./uploads` on disk.
- `src/lib/compress-image.ts` (new): resizes to 1600px JPEG in the browser. Used by `ReviewForm`, `admin/ProductForm` and `admin/CategoryForm`.
- `next.config.ts`: server action `bodySizeLimit: "4mb"`.

**SMS**
- `src/lib/sms.ts`: providers `console`, `twilio` and `msg91`, chosen by `SMS_PROVIDER`. MSG91 reads `MSG91_API_KEY`, falling back to `MSG91_AUTH_KEY`, plus `MSG91_TEMPLATE_ID`.
- `otpDevMode()` is now true only when `OTP_DEV_MODE === "true"`.
- `src/actions/auth.ts`: a failed SMS send shows an error to the user; admin codes are never returned to the browser in production.

**Demo mode (v0.2.1)**
- `src/lib/otp.ts`: `verifyOtp(phone, code, { allowAdminPin })` also accepts `ADMIN_DEMO_PIN`.
- `src/actions/auth.ts` passes `allowAdminPin` only when demo mode is on and the phone is an admin number.

**Releases page**
- `src/data/releases.ts` (v0.1.0, v0.2.0, v0.2.1) is rendered by `src/app/releases/page.tsx`.
- Linked from `Footer.tsx` and `app/account/page.tsx`.
- `package.json` version is 0.2.1.

**Playwright MCP**
- Added in `.mcp.json` at project scope (`npx @playwright/mcp@latest`). It only loads in a **new** Claude Code session after the user approves it.

**Memory system**
- `CLAUDE.md`, `docs/context/architecture.md`, `docs/context/decisions.md`, `docs/context/sessions/`, `docs/context/msg91-dlt-setup.md`, and the skill at `.claude/skills/save-memory/SKILL.md`.

**Vercel**
- CLI login via device flow; the folder is linked to project `thebagstudio-mvp` (team `sector-7`).
- Created the public Blob store `thebagstudio-photos`.
- Set Production env vars (see `architecture.md` → Deployment).
- Ran `prisma migrate deploy` against Neon. The deploy is Ready.

**Testing**
- Full Playwright E2E passes on Postgres (scripts are in the session scratchpad, not the repo): login, cart, checkout, failed and successful payment, review with photo, and admin create product / change order status.
- Live site after the seed: `/products` shows 21 items.
- An 18.8 MB worst-case photo was stored as roughly 0.9 MB.
- Demo PIN tested in production mode: shoppers see their code; admin sees none; a wrong PIN is rejected; the correct PIN opens `/admin`.
- Live site smoke test: all pages return 200.

## Bugs found / gotchas
- **Local `prisma dev` Postgres:** errors with `prepared statement "s0" already exists` (Postgres error 42P05). Fixed by adding `&pgbouncer=true&connection_limit=1` to the local URLs in `.env` and `.env.example`.
- **Prisma blocks destructive commands from AI agents:** `migrate reset` and `--force-reset` are refused (they need user consent). To get a fresh test DB, delete the `prisma dev` server or use a separately named one.
- **Quoted values in `.env`:** the user's `NEON_DATABASE_URL` is wrapped in **single quotes**. The first push sent the quotes to Vercel, which broke the DB URLs; they were re-pushed. When scripting values out of `.env`, strip both `'` and `"`.
- **`vercel link` creates `.env.local`:** it holds `VERCEL_OIDC_TOKEN` and `BLOB_READ_WRITE_TOKEN`, and Next.js gives it priority over `.env`. As a result, **local dev uploads also go to the production Blob store**.
- **Vercel Sensitive vars:** values can't be read back with `vercel env pull`.
- **Running builds while the user's dev server is up:** the user runs their own `npm run dev` on :3000. `next build` in the project dir overwrites `.next` and breaks it. Test in a scratch copy (rsync with **anchored** `--exclude /uploads`; an unanchored exclude also drops `src/app/uploads`) against a separate `prisma dev -n tbs-test` DB.
- **`ADMIN_DEMO_PIN` was rotated once:** the first value was discarded before it reached the user, and Vercel Sensitive vars can't be read back. A new PIN was set and the site redeployed (`vercel redeploy <url> --target production`); the user has the current PIN. **Env changes only take effect after a redeploy.** If the PIN is lost, set a new one the same way and give it to the user.
- **Playwright URL check:** `waitForURL(/\/admin$/)` also matches `/login?next=/admin`. Wait for the full URL (`B + "/admin"`) plus a page heading.
- **First admin login on a fresh DB is a "new user":** the name step appears first. The live admin user is now named "Admin".
- **Admin OTP in production mode:** it's hidden on screen. For local prod-mode tests, read the code from the server log (`[sms:console] OTP for …`) or use `ADMIN_DEMO_PIN`.

## Open items
1. **Real SMS (on hold until client approval and billing).** Follow `docs/context/msg91-dlt-setup.md`: DLT entity, header and template registration, then an MSG91 Sender ID and OTP template. When the user provides `MSG91_TEMPLATE_ID` and has credits:
   - set `SMS_PROVIDER=msg91`, `OTP_DEV_MODE=false` and `MSG91_TEMPLATE_ID` in Vercel Production,
   - remove `ADMIN_DEMO_PIN` from Vercel,
   - redeploy, then send one test OTP to a number the user gives,
   - add a release entry.
2. ~~Production catalog empty~~ **Done:** seeded 21 sample products and 10 categories on Neon with `SEED_REVIEWS=false` (new flag in `prisma/seed.ts`), so there are no made-up reviews on the live site. Before seeding, production had only the admin user. Real products will replace these after the client demo.
3. **Preview deployments:** env vars are Production-only except Blob, so Preview builds fail at `migrate deploy`. Add a Neon branch if previews are needed.
4. **Optional:** remove `BLOB_READ_WRITE_TOKEN` from `.env.local` so local uploads stay on disk.
5. **Not built yet:** a real payment gateway (Razorpay); per-IP rate limiting on OTP.
6. Vercel suggests enabling 2FA on the user's account.
