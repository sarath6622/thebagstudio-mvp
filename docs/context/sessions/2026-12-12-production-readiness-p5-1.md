# 2026-12-12 · P4.3 deferred; P5.1 compliance (v0.22.0)

## Asked
- "start p4.3": checked what would go in a queue, then asked the owner. **They chose "Skip P4.3 for now"** (D-080).
- "start p5.1" (plan → P5.1: DPDP Act, policy pages, business details in the footer).

## Decisions taken with the user
- **D-080 · P4.3 deferred.**
  - Nothing that exists needs a queue yet.
  - The Vercel team `sector-7` is on **Hobby** (non-commercial use only, daily crons), so the live store needs **Pro**.
  - Options were compared for later; our own Postgres job table is recommended.
- **D-081 · P5.1.** No questions were needed. Choices made and reported:
  - Business details as `null` placeholders (nothing invented), listed on the launch checklist.
  - A notice line at login, not a tick-box.
  - Self-serve download and deletion; orders kept 8 years for GST.
  - Sessions and login codes kept 1 year (DPDP rule 8(3)).
  - Footer shown on phones.

## Done
- **Business data:** `src/data/business.ts` (+ `business.test.ts`), and a launch item in `lib/env.ts`
  (`checkEnv(env, missing)`; `env.test.ts` mocks the details as filled and has one test for the missing list).
- **Pages:** `src/app/(legal)/` (layout, loading, privacy, terms, shipping, returns, contact, account-deleted),
  `components/PolicyPage.tsx`, `PolicyNav.tsx` and `policy-links.ts`. `Footer.tsx` rewritten (phones too).
- **Consent:**
  - `LoginForm.tsx`: a notice with links. The duplicate unlinked line in `app/login/page.tsx` was removed.
  - `CheckoutForm.tsx`: `PolicyNote`.
  - `actions/auth.ts` records `policyVersion`/`policyAcceptedAt`.
- **Customer data:**
  - `lib/my-data.ts` (+ `my-data.db.test.ts`, 4 tests).
  - `actions/account.ts`, `app/account/data/route.ts`.
  - `components/DeleteAccount.tsx`, and a "Your data" section plus a "Help, returns & policies" row on the account page.
  - `lib/uploads.ts` `deleteImages`, `lib/phone.ts` `phoneLabel` (used in the admin customers list, customer page and
    order page), `lib/limits.ts` `myData`, `lib/audit.ts` area "Customer accounts".
- **Retention:** `pruneSessions` (365 days), new `pruneOtpCodes`, both in the daily cron.
- **Fix:** `endSession()` expires the `__Host-` cookie with its attributes. This was the open bug from P4.1.
- **Schema:** `User.policyVersion`, `policyAcceptedAt`, `deletedAt`; migration
  `20261212110007_policy_consent_account_deletion` (three `ADD COLUMN`).
- **E2E:** `e2e/privacy.spec.ts` (footer → five pages, login notice; download + delete + cookie gone), plus
  `DELETING_CUSTOMER_PHONE` in `e2e/constants.ts`.
- **Docs:** `docs/context/compliance.md` (rules, code map, the owner's to-do, breach steps), D-080, D-081,
  architecture, plan, CLAUDE.md, release 0.22.0.

## Checked
- `npm run ci` green: 269 unit, 23 integration, 14 E2E on a production build, no drift.
- **By hand at 390×844** on a dev server (:3100, your local DB, which now has both of today's migrations):
  - privacy page (table fits, "[to be added]" highlighted), footer on a phone;
  - login notice, account page "Your data", the delete panel;
  - deleting a throwaway test account (9876500777) → `/account-deleted`, signed out.

## Shipped
- Committed as `8a80ca2` and pushed to `main` on 2026-12-12 (pre-push CI green).
- Staging serves 0.22.0. `/privacy`, `/terms`, `/shipping`, `/returns`, `/contact` and `/account-deleted` return 200 and
  show "[to be added]" for the missing business details. `/account/data` signed out redirects to login. Health is ok.

## Bugs found / gotchas
- **Server components can't import data from a `"use client"` module:** they get a client reference. Shared lists go
  in a plain module (`policy-links.ts`).
- **`"use server"` files may only export async functions:** the confirm word lives in `data/business.ts`.
- **`/account/data` mustn't use `force-dynamic`** (`cache-guard.test.ts`). Reading the session cookie already makes it
  dynamic.
- **The proxy's `/account` check matches `/account` and `/account/…` only,** so `/account-deleted` stays public.
- `prisma migrate dev --create-only` still fails on `prisma dev`; the migration was made with `migrate diff` (as in P4.2).

## Open items
- **Owner:**
  - fill in `src/data/business.ts` (legal name, address, email, phone, grievance officer, GSTIN);
  - confirm the policy numbers (list in `docs/context/compliance.md`);
  - have the five pages reviewed (ideally by a lawyer).
  - The launch checklist shows what's missing.
- **Before launch:** Vercel Pro for the team (D-080).
- **Later:** delete orders after 8 years (first due 2034).
- **Still open:** Better Stack monitors; Sentry DSN, `ALERT_WEBHOOK_URL`, `CSP_ENFORCE`, Turnstile keys; live project
  setup (Neon Singapore, Vercel `sin1`).

## Next
P5.2 GST invoices (needs the GSTIN and HSN codes from the owner).
