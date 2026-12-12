import { describe, expect, it } from "vitest";
import { business, missingBusinessDetails, orTbd, policy } from "./business";
import { ORDER_HOLD_MINUTES } from "@/lib/stock";

describe("business details", () => {
  it("lists every detail the policy pages, footer and Razorpay need", () => {
    const empty = { ...business, legalName: null, address: null, gstin: null, email: null, phone: null, grievanceOfficer: { ...business.grievanceOfficer, name: null, email: null, phone: null } };
    expect(missingBusinessDetails(empty)).toEqual(["legal name", "registered address", "GSTIN (printed on tax invoices)", "customer care email", "customer care phone", "grievance officer's name", "grievance officer's email or phone"]);
    const full = { ...business, legalName: "X", address: "Y", gstin: "32ABCDE1234F1Z5", email: "a@b.in", phone: "+91 98765 43210", grievanceOfficer: { ...business.grievanceOfficer, name: "Z", email: "g@b.in", phone: null } };
    expect(missingBusinessDetails(full)).toEqual([]);
  });

  it("shows a visible marker for anything not given yet", () => {
    expect(orTbd(null)).toBe("[to be added]");
    expect(orTbd("Kochi")).toBe("Kochi");
  });

  it("promises the same unpaid-order hold the checkout enforces", () => {
    expect(policy.unpaidHoldMinutes).toBe(ORDER_HOLD_MINUTES);
  });
});
