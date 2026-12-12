import { describe, expect, it } from "vitest";
import { FREE_SHIPPING_ABOVE, SHIPPING_FEE, discountPct, formatINR, shippingFor } from "./money";

describe("money", () => {
  it("formats paise as rupees, Indian style", () => {
    expect(formatINR(1250_00)).toBe("₹1,250");
    expect(formatINR(1_25_000_00)).toBe("₹1,25,000");
    expect(formatINR(999_50)).toBe("₹999.50");
    expect(formatINR(0)).toBe("₹0");
  });

  it("charges shipping below the free-shipping line only", () => {
    expect(shippingFor(0)).toBe(0); // empty cart
    expect(shippingFor(FREE_SHIPPING_ABOVE - 1)).toBe(SHIPPING_FEE);
    expect(shippingFor(FREE_SHIPPING_ABOVE)).toBe(0);
    expect(shippingFor(5000_00)).toBe(0);
    expect(SHIPPING_FEE).toBe(79_00);
  });

  it("rounds the discount and never goes negative", () => {
    expect(discountPct(999_00, 1499_00)).toBe(33);
    expect(discountPct(1500_00, 1500_00)).toBe(0);
    expect(discountPct(1600_00, 1500_00)).toBe(0);
  });
});
