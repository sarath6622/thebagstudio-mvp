import { describe, expect, it } from "vitest";
import { changes, describeChanges } from "./audit-diff";

describe("audit diff", () => {
  it("keeps only changed fields", () => {
    const d = changes({ name: "Tote", price: 109900, stock: 4, color: null }, { name: "Tote", price: 99900, stock: 4, color: "" });
    // null and "" are different values (cleared vs never set); only price really changed here besides that
    expect(d?.after).toMatchObject({ price: 99900 });
    expect(d?.before).toMatchObject({ price: 109900 });
    expect(d?.after).not.toHaveProperty("name");
  });

  it("returns null when nothing changed", () => {
    expect(changes({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toBeNull();
    expect(describeChanges(null)).toBe("no changes");
  });

  it("describes money in rupees and hides long text", () => {
    const d = changes({ price: 109900, stock: 4, description: "old", active: true }, { price: 99950, stock: 10, description: "new", active: false });
    expect(describeChanges(d)).toBe("price ₹1,099 → ₹999.50, stock 4 → 10, description changed, shown in store yes → no");
  });

  it("only compares the keys asked for", () => {
    expect(changes({ a: 1, b: 1 }, { a: 2, b: 2 }, ["a"])).toEqual({ before: { a: 1 }, after: { a: 2 } });
  });
});
