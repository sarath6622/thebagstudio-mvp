/**
 * GST maths for tax invoices and credit notes (P5.2, D-082). Pure (no DB), so it's unit-tested and the numbers
 * on a printed invoice always come from here.
 *
 * - Prices in the shop include GST (data/business.ts `policy.pricesIncludeTax`). Each line's tax is worked
 *   back out of its price: taxable = gross × 100 / (100 + rate), tax = gross − taxable. All in paise.
 * - Place of supply = the ship-to state. Same state as the shop: CGST + SGST (half each); else IGST.
 * - Delivery charges are part of the supply of the goods (a composite supply), taxed at the rate of the
 *   principal item: the line with the highest value. The accountant should confirm this.
 * - Credit notes (refunds) take the refunded amount off the invoice's lines in proportion to their value.
 * - Numbers: TBS/26-27/00001 (invoices) and CN/26-27/00001 (credit notes), one series each per financial year
 *   (April to March, India time). GST allows at most 16 characters: letters, digits, "-" and "/".
 */
import { istYmd } from "./dates";

/** GST state codes (first two digits of a GSTIN), keyed by the names in lib/india.ts STATES. */
export const GST_STATE_CODES: Record<string, string> = {
  "Jammu and Kashmir": "01", "Himachal Pradesh": "02", Punjab: "03", Chandigarh: "04", Uttarakhand: "05", Haryana: "06",
  Delhi: "07", Rajasthan: "08", "Uttar Pradesh": "09", Bihar: "10", Sikkim: "11", "Arunachal Pradesh": "12", Nagaland: "13",
  Manipur: "14", Mizoram: "15", Tripura: "16", Meghalaya: "17", Assam: "18", "West Bengal": "19", Jharkhand: "20",
  Odisha: "21", Chhattisgarh: "22", "Madhya Pradesh": "23", Gujarat: "24", "Dadra and Nagar Haveli and Daman and Diu": "26",
  Maharashtra: "27", Karnataka: "29", Goa: "30", Lakshadweep: "31", Kerala: "32", "Tamil Nadu": "33", Puducherry: "34",
  "Andaman and Nicobar Islands": "35", Telangana: "36", "Andhra Pradesh": "37", Ladakh: "38",
};

/** GST rates (percent) the product editor offers. */
export const GST_RATES = [0, 5, 12, 18, 28, 40] as const;

/** Lenient match ("kerala ", "KERALA" → "Kerala"); the checkout's state is typed or picked from STATES. */
export function canonicalState(state: string): string | null {
  const s = state.trim().toLowerCase().replace(/\s+/g, " ").replace(/&/g, "and");
  return Object.keys(GST_STATE_CODES).find((k) => k.toLowerCase() === s) ?? null;
}

export const stateCode = (state: string) => {
  const c = canonicalState(state);
  return c ? GST_STATE_CODES[c] : null;
};

/** "Kerala (32)", for the invoice's place of supply. */
export const stateWithCode = (state: string) => {
  const c = canonicalState(state);
  return c ? `${c} (${GST_STATE_CODES[c]})` : state.trim();
};

/** Intra-state (CGST + SGST) when the goods go to the shop's own state; anything else is inter-state (IGST). */
export const isIntraState = (sellerState: string, shipState: string) => {
  const a = canonicalState(sellerState);
  return !!a && a === canonicalState(shipState);
};

export const validHsn = (s: string) => /^\d{4}(\d{2})?(\d{2})?$/.test(s); // 4, 6 or 8 digits

/** Financial year of an instant, India time: "26-27" for 1 Apr 2026 – 31 Mar 2027. */
export function financialYear(d: Date): string {
  const [y, m] = istYmd(d).split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export type DocKind = "invoice" | "credit_note";
export const SERIES_PREFIX: Record<DocKind, string> = { invoice: "TBS", credit_note: "CN" };
export const documentNumber = (kind: DocKind, fy: string, seq: number) => `${SERIES_PREFIX[kind]}/${fy}/${String(seq).padStart(5, "0")}`;
export const DOC_TITLE: Record<DocKind, string> = { invoice: "Tax invoice", credit_note: "Credit note" };

export type TaxSplit = { taxable: number; cgst: number; sgst: number; igst: number };

/** Tax inside a GST-inclusive amount (paise). */
export function splitTax(gross: number, rate: number, intra: boolean): TaxSplit {
  const taxable = Math.round((gross * 100) / (100 + rate));
  const tax = gross - taxable;
  if (!intra) return { taxable, cgst: 0, sgst: 0, igst: tax };
  const cgst = Math.round(tax / 2);
  return { taxable, cgst, sgst: tax - cgst, igst: 0 };
}

export type TaxLine = TaxSplit & {
  name: string;
  hsn: string | null;
  quantity: number | null; // null on credit-note lines (an amount, not units)
  unitPrice: number | null; // GST-inclusive, as charged
  rate: number;
  gross: number; // GST-inclusive line amount = taxable + tax
};

export type InvoiceItem = { name: string; hsn: string | null; rate: number; price: number; quantity: number };

/** Lines of a tax invoice: the order's items, then delivery (if charged). */
export function invoiceLines(items: InvoiceItem[], shipping: number, intra: boolean): TaxLine[] {
  const lines: TaxLine[] = items.map((i) => {
    const gross = i.price * i.quantity;
    return { name: i.name, hsn: i.hsn, quantity: i.quantity, unitPrice: i.price, rate: i.rate, gross, ...splitTax(gross, i.rate, intra) };
  });
  if (shipping > 0 && lines.length) {
    const principal = lines.reduce((a, b) => (b.gross > a.gross || (b.gross === a.gross && b.rate > a.rate) ? b : a));
    lines.push({ name: "Delivery charges", hsn: principal.hsn, quantity: null, unitPrice: null, rate: principal.rate, gross: shipping, ...splitTax(shipping, principal.rate, intra) });
  }
  return lines;
}

export type Totals = TaxSplit & { total: number };

export function totalsOf(lines: TaxLine[]): Totals {
  const sum = (k: keyof TaxSplit | "gross") => lines.reduce((s, l) => s + l[k], 0);
  return { taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), total: sum("gross") };
}

/**
 * Lines of a credit note for `amount` (GST-inclusive paise) against an invoice: the amount is shared across the
 * invoice's lines by value (largest remainder, so the shares add up exactly), and each share's tax is worked
 * out at its line's rate. A full refund mirrors the invoice exactly.
 */
export function creditLines(invoice: TaxLine[], amount: number, intra: boolean): TaxLine[] {
  const total = invoice.reduce((s, l) => s + l.gross, 0);
  if (total <= 0 || amount <= 0) return [];
  const capped = Math.min(amount, total);
  const raw = invoice.map((l) => (l.gross * capped) / total);
  const shares = raw.map(Math.floor);
  let left = capped - shares.reduce((s, n) => s + n, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    shares[i]++;
    left--;
  }
  return invoice
    .map((l, i) => ({ name: l.name, hsn: l.hsn, quantity: null, unitPrice: null, rate: l.rate, gross: shares[i], ...splitTax(shares[i], l.rate, intra) }))
    .filter((l) => l.gross > 0);
}

/** Rate-wise summary (the tax table under the lines): one row per GST rate. */
export function byRate(lines: TaxLine[]): (TaxSplit & { rate: number })[] {
  const m = new Map<number, TaxSplit & { rate: number }>();
  for (const l of lines) {
    const r = m.get(l.rate) ?? { rate: l.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    r.taxable += l.taxable;
    r.cgst += l.cgst;
    r.sgst += l.sgst;
    r.igst += l.igst;
    m.set(l.rate, r);
  }
  return [...m.values()].sort((a, b) => a.rate - b.rate);
}

/** The whole document as printed, stored on Invoice.data so it never changes after issue. */
export type TaxDocument = {
  v: 1;
  kind: DocKind;
  number: string;
  issuedAt: string; // ISO
  seller: { brand: string; legalName: string | null; address: string | null; gstin: string | null; state: string; stateCode: string | null };
  buyer: { name: string; phone: string; address: string[]; state: string; pincode: string };
  placeOfSupply: string; // "Kerala (32)"
  intra: boolean;
  order: { number: string; placedAt: string; paymentMethod: string | null };
  against?: { number: string; issuedAt: string }; // credit notes
  reason?: string; // credit notes
  lines: TaxLine[];
  totals: Totals;
};
