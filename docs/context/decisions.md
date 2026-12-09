# Decision log

Each entry: what we chose, why, and what we gave up. Newest at the bottom. Reference as D-xxx in code reviews and session logs.

**D-001 · Next.js App Router + Server Actions, no separate API** (2026-12-08)
One codebase, fewest moving parts for an MVP; Server Components read via Prisma directly. Trade-off: a future native mobile app would need API routes added.

**D-002 · Phone + OTP only, our own OTP table (not Firebase/Twilio Verify)** (2026-12-08)
User's top requirement is frictionless login. Owning OTP generation keeps the SMS provider swappable (Twilio, MSG91) and lets dev mode show codes. Codes hashed, rate-limited per phone. Trade-off: per-IP rate limiting still TODO.

**D-003 · JWT session cookie (jose), role re-checked from DB** (2026-12-08)
Middleware needs an edge-safe check without DB; real authorisation re-reads the user from DB so a demoted admin loses access immediately on server actions.

**D-004 · Prices in integer paise** (2026-12-08)
Avoids float rounding. Admin enters rupees; converted in `saveProduct`.

**D-005 · Strings instead of Prisma enums for status/role** (2026-12-08)
Started on SQLite (enums unsupported at the time). Kept after moving to Postgres to avoid a migration; candidates for enums later.

**D-006 · URL-driven filters with facets from base scope** (2026-12-08)
Shareable/back-button friendly; facet counts don't collapse as you select (Amazon pattern).

**D-007 · Guest cart in a cookie, merged on login** (2026-12-08)
Lets people shop before logging in (UX requirement). Cookie holds only ids+qty.

**D-008 · Order item snapshots; stock decremented only on payment success** (2026-12-08)
Past orders stay accurate after product edits; unpaid orders don't hold stock. Trade-off: two buyers can both reach payment for the last unit — the conditional decrement makes the second payment fail cleanly.

**D-009 · Payment behind a `PaymentGateway` interface with a Dummy implementation** (2026-12-08)
User asked for dummy payments now, real later. Razorpay is the intended next gateway.

**D-010 · Generated SVG placeholders for seed images** (2026-12-08)
No dependency on external image hosts; works offline.

**D-011 · Login page must not server-redirect logged-in users** (2026-12-08)
Setting the session cookie in a server action re-renders /login; a redirect there skipped the name step for new users (bug found in E2E). LoginForm handles the "already logged in" redirect client-side, only on arrival.

**D-012 · PostgreSQL on Neon + Vercel Blob for production** (2026-12-09)
Vercel's filesystem is ephemeral/read-only, so SQLite files and disk uploads can't work there. User chose Neon + Blob. Local dev uses `prisma dev` (local Prisma Postgres) since Docker isn't normally running; uploads fall back to disk without a Blob token.

**D-013 · Real SMS via Twilio or MSG91, selected by SMS_PROVIDER** (2026-12-09)
User chose real SMS over on-screen OTP for the live site (on-screen OTP on a public URL would let anyone log in as admin). Implemented both over plain HTTP (no SDKs). MSG91 is cheaper/simpler for India DLT; Twilio easier to start with. `OTP_DEV_MODE` now defaults OFF; admin codes never shown in production.

**D-014 · Compress images in the browser before upload** (2026-12-09)
Vercel function bodies are capped at 4.5 MB and phone photos are 3–8 MB. Resize to 1600px JPEG client-side instead of direct-to-Blob client uploads — simpler and also speeds up mobile uploads. Server action limit raised to 4 MB.

**D-015 · Release notes as typed data rendered at /releases** (2026-12-09)
User wants a page listing added/changed/fixed/removed per version. `src/data/releases.ts` is the source of truth; `package.json` version must match.

**D-016 · Project memory in the repo (CLAUDE.md + docs/context) and a `save-memory` skill** (2026-12-09)
User wants fresh sessions to know why every file exists. Repo docs travel with the code and git history. Skill is named `save-memory` because `/memory` is a built-in Claude Code command.

**D-017 · Real SMS on hold; live site runs demo mode with a private admin PIN** (2026-12-09)
Partly supersedes D-013. The user needs a client demo before paying for SMS and DLT registration. Production uses `OTP_DEV_MODE=true` and `SMS_PROVIDER=console`, so shoppers see their code on screen. Admin codes are still never shown in production, because otherwise any visitor could open /admin. Instead, admin numbers may enter `ADMIN_DEMO_PIN`. It's accepted only in demo mode, only for admin phones, only after an OTP request, and it counts toward the attempt limit (`src/lib/otp.ts` `allowAdminPin`). Trade-off: a static secret is weaker than an OTP, so remove it when real SMS goes live. Rejected: on-screen OTP for everyone (admin takeover), and reading admin codes from Vercel logs (clumsy in a live demo).

**D-018 · Vercel env managed via CLI; Neon connected manually, not via the Storage integration** (2026-12-09)
The user created Neon themselves and put the pooled URL in `.env` as `NEON_DATABASE_URL`. Vercel `DATABASE_URL` is that pooled URL; `DATABASE_URL_UNPOOLED` is the same host without `-pooler`. Production gets a separate `AUTH_SECRET` from local. The Blob store was created with `vercel blob create-store`. Vars are Production-only (except Blob), so preview deploys are not set up yet.

**D-019 · MSG91 key variable named `MSG91_API_KEY`** (2026-12-09)
Matches the name the user chose; `MSG91_AUTH_KEY` is still accepted as a fallback.

**D-020 · Live site seeded with the sample catalog, without reviews** (2026-12-09)
The client demo needs a browsable store, and adding 21 products by hand wasn't practical. Production was seeded with `SEED_REVIEWS=false` (`prisma/seed.ts`), so there are no made-up reviewers or reviews that visitors could mistake for real customer feedback. Placeholder SVG images are used. Replace them with the client's real catalog after approval. Note that re-running the seed wipes products, orders and reviews.
