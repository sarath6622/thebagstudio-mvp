# 2026-12-10 · P1.5 Daily payment check (v0.8.3) — P1 complete

## Asked
- Commit + push P1.4 (`89cab52`, QA deployed v0.8.2 incl. migration), start P1.5.

## Changed (D-058)
- Migration `20261210230000_payment_reconciliation`: `PaymentIssue`, `ReconciliationRun`.
- `src/lib/reconcile.ts` (`decide`, `reconcilePayments`, `ISSUE_LABEL`) + `reconcile.test.ts` (8 cases).
- Gateway: `listPayments({from,to})` (Razorpay pages 100 at a time; dummy returns none), `NormalizedPayment.createdAt` / `.site`, `SITE_ID` in Razorpay order + checkout notes, `CheckoutParams.site`.
- `refunds.settleRefund` (moved out of the webhook; used by both).
- `src/lib/cron-auth.ts` (`isCronRequest`, shared by both cron routes), `/api/cron/reconcile`, `vercel.json` second cron (02:30 UTC).
- Admin: `/admin/payments` page, `components/admin/PaymentCheck.tsx` (Check now, Mark resolved), `runPaymentCheck` / `resolvePaymentIssue` actions, sidebar "Payment issues" with a red badge, dashboard banner.
- Release 0.8.3, D-058, architecture, plan (P1.5 ticked, P1 complete), CLAUDE.md.

## Verified
- tsc, lint, 176 unit tests.
- Local, Razorpay test: paid an order with the browser confirmation blocked (no webhook reaches localhost) → Check now recorded it ("Missed payment, recorded", order confirmed). QA's payments (untagged, other DB) → 6 "unknown order" issues. Mark resolved with a note; Check now again → 0 new issues, resolved one stays resolved. Refunded the order, backdated `sentAt` 1h → Check now settled it from Razorpay (`processed`, history line). Cron route 401 without the secret. Screens: payment issues page, dashboard banner, sidebar badge.
- Local test data removed (order, issues, runs), stock 22.

## Notes
- After this deploys, QA's first check will flag today's earlier payments (untagged) for orders it doesn't have, e.g. local test payments: mark them resolved ("local test"). New payments carry `site` and are skipped by the other site.
- Revenue/reports still don't subtract refunds (from P1.4 notes).

## Next
- P2 (auth & security), starting P2.1 revocable DB-backed sessions. P2.10 India time is small and can be slotted in any time.
