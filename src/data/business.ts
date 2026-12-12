import { FREE_SHIPPING_ABOVE, SHIPPING_FEE } from "@/lib/money";

/**
 * The business behind the shop, and the numbers its policies promise (plan P5.1, D-081). Every policy page, the
 * footer and the contact page read from here, so a change is made once.
 *
 * `null` = not given yet. Pages show "to be added" in its place, and `missingBusinessDetails()` lists it on the
 * owner's "Ready for real customers?" checklist: Razorpay (live keys) and the Consumer Protection (E-Commerce)
 * Rules 2020 need the legal name, address, contact and grievance officer on the site.
 *
 * Bump POLICY_VERSION whenever the wording of the privacy notice or terms changes in a way customers should see:
 * customers are shown the notice again and their acceptance is recorded with the new version (User.policyVersion).
 */
export const POLICY_VERSION = "2026-12-12.2"; // .2: search and browsing history added (D-085)
/** Shown as "Last updated" on every policy page. */
export const POLICIES_UPDATED = "12 December 2026";

export type Business = {
  brand: string;
  legalName: string | null; // registered name of the business (proprietor / firm / company)
  address: string | null; // registered office address, one line per comma
  gstin: string | null; // printed on every tax invoice and credit note (P5.2, D-082)
  /** Where the shop is registered: orders shipped inside it are charged CGST + SGST, anywhere else IGST. */
  state: string; // one of STATES in lib/india.ts
  email: string | null; // customer care
  phone: string | null; // customer care, +91…
  hours: string;
  grievanceOfficer: { name: string | null; designation: string; email: string | null; phone: string | null };
};

export const business: Business = {
  brand: "The Bag Studio",
  legalName: null,
  address: null,
  gstin: null,
  state: "Kerala",
  email: null,
  phone: null,
  hours: "Monday to Saturday, 10 am to 6 pm (India time)",
  grievanceOfficer: { name: null, designation: "Grievance Officer", email: null, phone: null },
};

/** Policy numbers. Defaults follow what the shop already promises (product pages, checkout); the owner confirms them. */
export const policy = {
  shipsTo: "anywhere in India",
  freeShippingAbove: FREE_SHIPPING_ABOVE, // paise
  shippingFee: SHIPPING_FEE, // paise, below the free-shipping amount
  dispatchDays: "1–2 working days",
  deliveryDays: "3–7 working days after dispatch (usually sooner within Kerala)",
  unpaidHoldMinutes: 15, // = ORDER_HOLD_MINUTES in lib/stock.ts (business.test.ts checks)
  returnDays: 7, // from delivery
  /** Taken off the refund when a return isn't our fault (change of mind). Damaged, defective or wrong items: free. */
  returnShippingFee: SHIPPING_FEE, // paise
  pricesIncludeTax: true, // prices shown include GST
  damagedReportHours: 48, // from delivery: damaged, defective or wrong item
  refundDays: "5–7 working days", // after the refund is issued, for the bank or card to show it
  /** What we keep, and for how long (the privacy notice's retention section and the daily clean-up). */
  retention: {
    orderYears: 8, // GST law: accounts and records for 72 months after the annual return is due
    loginRecordDays: 365, // login codes and signed-in devices, kept a year after they end (DPDP Rules 2025, rule 8(3))
    historyDays: 90, // search log and recently viewed products (D-084, D-085)
  },
} as const;

/** Business details still missing, as readable labels (empty when everything is filled in). */
export function missingBusinessDetails(b: Business = business): string[] {
  const missing: string[] = [];
  if (!b.legalName) missing.push("legal name");
  if (!b.address) missing.push("registered address");
  if (!b.gstin) missing.push("GSTIN (printed on tax invoices)");
  if (!b.email) missing.push("customer care email");
  if (!b.phone) missing.push("customer care phone");
  if (!b.grievanceOfficer.name) missing.push("grievance officer's name");
  if (!b.grievanceOfficer.email && !b.grievanceOfficer.phone) missing.push("grievance officer's email or phone");
  return missing;
}

/** For pages: the value, or a visible "to be added" marker. */
export const orTbd = (v: string | null | undefined) => v ?? "[to be added]";

/** The word a customer types to confirm "Delete my account", so a stray tap can't delete it. */
export const DELETE_CONFIRM_WORD = "DELETE";
