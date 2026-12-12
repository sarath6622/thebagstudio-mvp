# Compliance: policies, customer data, breaches (plan P5.1, D-081)

What the shop does for India's rules, what the owner still has to give or confirm, and what to do if personal data
leaks. Written 2026-12-12. **This isn't legal advice.** The policy pages are plain-language drafts for the owner to
check, ideally with a lawyer, before launch.

## Rules this covers
- **Digital Personal Data Protection Act 2023 + DPDP Rules 2025** (notified 13–14 Nov 2025; most duties apply from
  **13 May 2027**): notice before consent, consent or "legitimate use", rights to access, correction, erasure,
  nomination and grievance redressal (reply within 90 days), a published contact, security safeguards, keeping
  processing logs for at least one year (rule 8(3)), and breach notification (below).
- **Consumer Protection (E-Commerce) Rules 2020:** show the legal name, office address, customer care contact, and a
  grievance officer's name, designation and contact. Acknowledge complaints within 48 hours and resolve them within a month.
- **Razorpay live activation:** the site must have Contact us, Terms, Privacy, Shipping, and Cancellation & refunds
  pages (and visible pricing).

## Where it lives in the code
- `src/data/business.ts`:
  - Business details (`null` = not given yet) and policy numbers.
  - `POLICY_VERSION` / `POLICIES_UPDATED`.
  - `missingBusinessDetails()`, which feeds the launch checklist (`lib/env.ts`).
- **Pages** (`src/app/(legal)/`):
  - `/contact`, `/shipping`, `/returns`, `/privacy`, `/terms`, `/account-deleted`.
  - Linked from the footer (`components/Footer.tsx`, phones too), the account page, the login form and checkout.
- **Notice → consent:** the login form shows "By continuing, you agree to our Terms and Privacy notice". Logging in
  records `User.policyVersion` + `policyAcceptedAt`, updated when `POLICY_VERSION` changes. Checkout shows which
  policies an order agrees to.
- **Customer rights** (`lib/my-data.ts`; the account page's "Your data" section):
  - "Download my data" → `/account/data` (JSON; 5 a day).
  - "Delete my account" → `actions/account.ts` → `deleteMyAccount`.
- **Retention:** the daily cron (`/api/cron/expire-orders`) deletes sessions and login codes older than
  `policy.retention.loginRecordDays` (365).

## What deleting an account does
- **Refused while an order is open:** unpaid (the customer pays or cancels it), or paid and not yet delivered.
  Also refused for staff accounts.
- **Erased:**
  - name; the phone becomes `deleted:<userId>`, so the number can sign up again;
  - saved addresses, cart and reviews (ratings are recomputed);
  - review photos (Blob / disk files too);
  - sessions, backup codes, login codes, and the authenticator secret.
- **Kept:** orders, payments and refunds, with their delivery name, phone and address, for 8 years (GST: records for
  72 months after the annual return is due). The admin shows such customers as "Deleted account".
- **Recorded:** one `AuditLog` row, `customer.delete_account` (no phone or name), as proof the request was carried out.
- **Not built yet:** deleting orders after 8 years. The first orders reach 8 years in 2034; add a yearly clean-up before then.

## The owner still has to
1. **Fill in `src/data/business.ts`:** legal name, registered address, customer care email and phone, grievance officer
   (name, plus email or phone), GSTIN (printed on every tax invoice and credit note, D-082). "Ready for real customers?" on `/admin/team` lists
   what's missing; `LAUNCHED=true` refuses to start until it's done.
2. **Confirm the policy numbers** (defaults follow what product pages and checkout already promise):
   - dispatch 1–2 working days; delivery 3–7 working days;
   - free delivery from ₹999, otherwise ₹79; cash on delivery at no extra charge;
   - returns within 7 days, unused, with tags; drinkware not returnable once used;
   - damaged, defective or wrong items reported within 48 h, with photos;
   - return shipping ₹79 off the refund for a change of mind (free if it's our fault);
   - refunds within 2 working days of receiving the item; banks take 5–7 working days;
   - prices include GST; disputes go to the courts where the registered office is.
3. **Have the five pages read** (ideally by a lawyer), then change `POLICIES_UPDATED`, and `POLICY_VERSION` if the
   wording changed.
4. **GST (D-082):** give the HSN code and GST rate for every product (Products → edit → GST; until then its orders
   can't be shipped), and have the accountant confirm: invoice at dispatch, delivery taxed at the main item's rate,
   and whether the shop is GST-registered at all (if not, invoices become bills of supply).
5. **Before switching on each service**, check it's named in the privacy notice: Razorpay, couriers, MSG91, Cloudflare
   Turnstile, Vercel, Neon, Sentry, India Post. A new one means updating the notice and bumping `POLICY_VERSION`.

## If personal data leaks (breach response)
DPDP Rules 2025, rule 7: tell the **Data Protection Board** and **every affected customer** without delay, then send the
Board a detailed report **within 72 hours** of becoming aware of it.
1. **Contain:** rotate whatever leaked or could have:
   - `AUTH_SECRET` signs everyone out;
   - the Neon password (Neon console → Roles → reset), then update `DATABASE_URL`/`_UNPOOLED` in Vercel;
   - `BLOB_READ_WRITE_TOKEN`, Razorpay keys and the webhook secret, `CRON_SECRET`.
   Remove the access that was abused: an admin on `/admin/team`, a Vercel or GitHub member.
2. **Find out:**
   - what, whose, when and how, from `/admin/activity` (`AuditLog`), Vercel logs, Sentry, Neon;
   - signed-in devices (`Session` rows: IP and browser, kept a year).
   Write down times as you go.
3. **Tell people, without delay:**
   - **Board:** the intimation with a short description (nature, extent, timing, location, likely impact).
   - **Customers:** by SMS or email, in plain words: what happened, the likely impact, what we've done, what they can do
     (for example, watch for calls asking for OTPs), and the Grievance Officer's contact.
4. **Within 72 hours,** the detailed report to the Board:
   - facts and circumstances, and the cause;
   - mitigation and the steps taken;
   - findings about who was responsible, if known;
   - the notifications sent.
5. **Afterwards:** fix the cause, add a test or guard, and record it in `docs/context/decisions.md`.
