import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, canTransition, nextStatuses, transitionError, type OrderActor, type OrderStatus } from "./order-state";

const ACTORS: OrderActor[] = ["customer", "admin", "system"];

// The full expected table: "from>to" → actors allowed. Every pair NOT listed must be refused for everyone.
const EXPECTED: Record<string, OrderActor[]> = {
  "PENDING_PAYMENT>PAID": ["system", "admin"],
  "PENDING_PAYMENT>PAYMENT_FAILED": ["system"],
  "PENDING_PAYMENT>CANCELLED": ["customer", "admin"],
  "PAYMENT_FAILED>PAID": ["system", "admin"],
  "PAYMENT_FAILED>PAYMENT_FAILED": ["system"],
  "PAYMENT_FAILED>CANCELLED": ["customer", "admin"],
  "PAID>SHIPPED": ["admin"],
  "PAID>DELIVERED": ["admin"],
  "PAID>CANCELLED": ["admin"],
  "SHIPPED>DELIVERED": ["admin"],
  "SHIPPED>PAID": ["admin"],
  "SHIPPED>CANCELLED": ["admin"],
  "DELIVERED>SHIPPED": ["admin"],
  "DELIVERED>CANCELLED": ["admin"],
  "PENDING_PAYMENT>EXPIRED": ["system"],
  "PAYMENT_FAILED>EXPIRED": ["system"],
  "EXPIRED>PENDING_PAYMENT": ["customer"],
  "EXPIRED>PAID": ["system", "admin"],
  "EXPIRED>CANCELLED": ["admin"],
};

describe("order state machine", () => {
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      for (const actor of ACTORS) {
        const allowed = EXPECTED[`${from}>${to}`]?.includes(actor) ?? false;
        it(`${actor}: ${from} → ${to} is ${allowed ? "allowed" : "refused"}`, () => {
          expect(canTransition(from, to, actor)).toBe(allowed);
        });
      }
    }
  }

  it("the expected table only names real statuses", () => {
    for (const key of Object.keys(EXPECTED)) {
      const [from, to] = key.split(">");
      expect(ORDER_STATUSES).toContain(from as OrderStatus);
      expect(ORDER_STATUSES).toContain(to as OrderStatus);
    }
  });

  it("refuses unknown statuses", () => {
    expect(canTransition("PAID", "LOST", "admin")).toBe(false);
    expect(canTransition("LOST", "PAID", "system")).toBe(false);
    expect(nextStatuses("LOST", "admin")).toEqual([]);
  });

  it("system can never move an order backwards after payment (late webhook safety)", () => {
    for (const from of ["SHIPPED", "DELIVERED", "CANCELLED"] as const) {
      expect(nextStatuses(from, "system")).toEqual([]);
    }
    expect(nextStatuses("PAID", "system")).toEqual([]);
  });

  it("cancelled is final for everyone", () => {
    for (const actor of ACTORS) expect(nextStatuses("CANCELLED", actor)).toEqual([]);
  });

  it("nextStatuses excludes staying put", () => {
    expect(nextStatuses("PAYMENT_FAILED", "system")).toEqual(["PAID", "EXPIRED"]);
    expect(nextStatuses("EXPIRED", "customer")).toEqual(["PENDING_PAYMENT"]);
    expect(nextStatuses("PAID", "admin")).toEqual(["SHIPPED", "DELIVERED", "CANCELLED"]);
    expect(nextStatuses("PENDING_PAYMENT", "customer")).toEqual(["CANCELLED"]);
  });

  it("explains refusals in shop-owner words", () => {
    expect(transitionError("CANCELLED", "PAID")).toMatch(/can't be reopened/);
    expect(transitionError("SHIPPED", "PENDING_PAYMENT")).toMatch(/can't go back to unpaid/);
    expect(transitionError("PENDING_PAYMENT", "SHIPPED")).toMatch(/Confirm the order/);
    expect(transitionError("EXPIRED", "DELIVERED")).toMatch(/Confirm the order/);
    expect(transitionError("PAID", "NOPE")).toBe("Unknown status.");
  });
});
