import { describe, expect, it } from "vitest";
import { GST_STATE_CODES, creditLines, documentNumber, financialYear, invoiceLines, isIntraState, splitTax, stateWithCode, totalsOf, validHsn } from "./gst";
import { STATES } from "./india";

describe("GST maths", () => {
  it("works the tax back out of a GST-inclusive price", () => {
    expect(splitTax(118_00, 18, false)).toEqual({ taxable: 100_00, cgst: 0, sgst: 0, igst: 18_00 });
    expect(splitTax(118_00, 18, true)).toEqual({ taxable: 100_00, cgst: 9_00, sgst: 9_00, igst: 0 });
    // Odd paise: halves still add up to the tax
    const s = splitTax(999_00, 5, true);
    expect(s.taxable + s.cgst + s.sgst).toBe(999_00);
    expect(Math.abs(s.cgst - s.sgst)).toBeLessThanOrEqual(1);
    expect(splitTax(500_00, 0, true)).toEqual({ taxable: 500_00, cgst: 0, sgst: 0, igst: 0 });
  });

  it("charges CGST + SGST inside the shop's state and IGST elsewhere", () => {
    expect(isIntraState("Kerala", " kerala ")).toBe(true);
    expect(isIntraState("Kerala", "Tamil Nadu")).toBe(false);
    expect(isIntraState("Kerala", "Atlantis")).toBe(false);
    expect(stateWithCode("Kerala")).toBe("Kerala (32)");
  });

  it("knows the GST code of every state in the checkout picker", () => {
    for (const s of STATES) expect(GST_STATE_CODES[s], s).toMatch(/^\d\d$/);
  });

  it("taxes delivery at the rate of the highest-value item", () => {
    const lines = invoiceLines(
      [
        { name: "Bottle", hsn: "7323", rate: 5, price: 899_00, quantity: 1 },
        { name: "Backpack", hsn: "4202", rate: 18, price: 2499_00, quantity: 1 },
      ],
      49_00,
      false,
    );
    expect(lines.at(-1)).toMatchObject({ name: "Delivery charges", rate: 18, hsn: "4202", gross: 49_00, quantity: null });
    const t = totalsOf(lines);
    expect(t.total).toBe(899_00 + 2499_00 + 49_00);
    expect(t.taxable + t.igst).toBe(t.total);
  });

  it("splits a credit note across the invoice by value, adding up exactly", () => {
    const inv = invoiceLines(
      [
        { name: "A", hsn: "4202", rate: 18, price: 333_33, quantity: 1 },
        { name: "B", hsn: "7323", rate: 5, price: 666_67, quantity: 2 },
      ],
      0,
      true,
    );
    const part = creditLines(inv, 500_01, true);
    expect(totalsOf(part).total).toBe(500_01);
    for (const l of part) expect(l.taxable + l.cgst + l.sgst).toBe(l.gross);
    // A full refund mirrors the invoice
    const full = creditLines(inv, totalsOf(inv).total, true);
    expect(totalsOf(full)).toEqual(totalsOf(inv));
    // Never more than the invoice
    expect(totalsOf(creditLines(inv, 10_000_000_00, true)).total).toBe(totalsOf(inv).total);
  });

  it("numbers documents per Indian financial year, within GST's 16 characters", () => {
    expect(financialYear(new Date("2026-03-31T18:29:00Z"))).toBe("25-26"); // 31 Mar, 11:59 pm IST
    expect(financialYear(new Date("2026-03-31T18:30:00Z"))).toBe("26-27"); // 1 Apr, midnight IST
    expect(financialYear(new Date("2099-12-31T00:00:00Z"))).toBe("99-00");
    expect(documentNumber("invoice", "26-27", 1)).toBe("TBS/26-27/00001");
    expect(documentNumber("credit_note", "26-27", 42)).toBe("CN/26-27/00042");
    expect(documentNumber("invoice", "26-27", 999_999).length).toBeLessThanOrEqual(16);
    for (const n of [documentNumber("invoice", "26-27", 7), documentNumber("credit_note", "26-27", 7)]) expect(n).toMatch(/^[A-Z0-9/-]{1,16}$/);
  });

  it("accepts 4, 6 or 8 digit HSN codes", () => {
    expect(["4202", "420292", "42029200"].every(validHsn)).toBe(true);
    expect(["42", "42029", "4202A", ""].some(validHsn)).toBe(false);
  });
});
