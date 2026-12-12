# 2026-12-12 · Production readiness P5.2: GST invoices (v0.23.0, D-082)

## Asked
"start p5.2": GST-compliant invoices with sequential numbering (plan P5.2).

## Decided (my defaults, recorded in D-082; the accountant should confirm)
- Invoice **at dispatch** (SHIPPED, or DELIVERED straight from confirmed), in the status-change transaction.
- **No HSN/rate → no shipping** (clear error naming the products) rather than a blank or 0% invoice.
- Delivery charges taxed at the **highest-value line's** rate (composite supply).
- Credit note per **processed** refund on an invoiced order, pro rata across the lines, capped at what's left.
- Numbers `TBS/26-27/00001`, `CN/26-27/00001`, per financial year in India time.

## Done
- **Schema** (migration `20261212140000_gst_invoices`, made with `migrate diff` from the HEAD schema, real SQL
  checked): `Product.hsnCode/gstRate`, `OrderItem.hsnCode/gstRate`, `Invoice`, `InvoiceCounter`.
- **Code:**
  - `lib/gst.ts` (+ `gst.test.ts`, 7 tests) and `lib/invoices.ts` (+ `invoices.db.test.ts`, 6 tests, including
    parallel numbering);
  - `components/TaxDocumentSheet.tsx`; `InvoiceSheet` renamed `PackingSlip`;
  - pages: admin and customer invoice pages, a Tax invoice box on the admin order page, a link on the customer's
    order page, the GST register + `/admin/reports/gst` CSV;
  - forms and wiring: the product editor's GST card, `saveProduct` fields + audit, the `placeOrder` snapshot,
    `issueInvoice` in `updateOrderStatus`/`updateShipping`, `issueCreditNotes` in `lib/refunds.ts`, catch-up in
    the reconcile cron;
  - data: the launch checklist (untaxed products; GSTIN in `missingBusinessDetails`), `formatINRExact`, my-data
    export lists invoices, seed and fixtures with sample GST details, seed/demo clean-up delete invoices first.
- **Fix:** the customer order page's payment reference wraps (`break-all`). The dummy gateway's long ref pushed the
  page wider than a phone and the header covered the new link (found by the E2E).
- **E2E:** `checkout.spec.ts`: shipping issues `TBS/…`, the admin invoice shows "Place of supply: Kerala (32)" and
  CGST, the customer opens their invoice, another customer gets not-found for it.

## Checked
- `npm test` 276 ✓, `npm run test:db` ✓, `npm run test:e2e` 14 ✓, `E2E_SERVER=prod npm run test:e2e` 14 ✓,
  `tsc`, lint (0 errors; existing warnings only).
- **By hand at 390×844** on a dev server (:3100, your local DB; Playwright script, since the MCP browser was in use):
  shipping refused without HSN → set HSN 4202 / 18% on "Daypack 22" → shipped your own test order TBS-HHSEY3S5 →
  invoice TBS/26-27/00001 (₹2,117.80 + CGST ₹190.60 + SGST ₹190.60 = ₹2,499) → customer invoice page → GST register
  → CSV download through the authenticator prompt.
- Your local DB now has that invoice and the Daypack's GST details.

## Gotchas
- RESTRICT foreign keys on `Invoice`: seed/demo clean-up must delete credit notes, then invoices, then the counter,
  before refunds and orders (the first E2E run failed on this).
- `getByText("Kerala (32)")` matches twice (seller state and place of supply).
- `Date.now()` in a server component trips the React Compiler purity rule: compute in a helper and pass props.

## Open items
- **Owner:** GSTIN; HSN code + GST rate for every product; accountant to confirm D-082's rules and whether the shop
  is GST-registered (if not, switch to bill of supply).
- **Staging after deploy:** sample products have no GST details, so shipping there is refused until they're filled
  in (or `SEED_REVIEWS=false npm run db:seed` against staging, which wipes orders).
- **Later:** B2B invoices (buyer GSTIN at checkout); e-invoicing only above ₹5 crore.

## Next
P5.3 backups + tested point-in-time restore.
