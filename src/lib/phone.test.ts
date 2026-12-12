import { describe, expect, it } from "vitest";
import { maskPhone, normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it("accepts the ways Indians type a mobile number", () => {
    for (const s of ["9876543210", "98765 43210", "+91 98765-43210", "919876543210", "09876543210", "(+91) 98765 43210"]) {
      expect(normalizePhone(s)).toBe("+919876543210");
    }
  });

  it("refuses landlines, short numbers and other countries", () => {
    for (const s of ["", "12345", "5876543210", "0484 2345678", "+1 415 555 0100", "98765432101", "abc"]) {
      expect(normalizePhone(s)).toBeNull();
    }
  });

  it("masks for display", () => {
    expect(maskPhone("+919876543210")).toBe("+91 98•••••210");
  });
});
