import { beforeAll, describe, expect, it, vi } from "vitest";
import type { NormalizedPayment } from "./payments";

vi.mock("./db", () => ({ db: {} }));
vi.mock("./mark-paid", () => ({ markOrderPaid: vi.fn() }));
vi.mock("./refunds", () => ({ settleRefund: vi.fn() }));

let decide: typeof import("./reconcile").decide;
beforeAll(async () => {
  process.env.AUTH_SECRET = "test-secret-for-unit-tests-only-0123456789";
  process.env.PAYMENT_PROVIDER = "dummy";
  ({ decide } = await import("./reconcile"));
});

const now = new Date("2026-12-10T12:00:00Z");
const pay = (o: Partial<NormalizedPayment> = {}): NormalizedPayment => ({
  providerPaymentId: "pay_1", providerOrderId: "order_1", amount: 159900, method: "UPI", status: "captured", createdAt: new Date("2026-12-10T10:00:00Z"), ...o,
});
const order = { number: "TBS-1" };

describe("daily payment check decisions (D-058)", () => {
  it("captured and recorded with the same amount: fine", () => {
    expect(decide(pay(), { amount: 159900 }, order, now)).toEqual({ kind: "ok" });
  });
  it("captured, not recorded, our order: record it (missed webhook)", () => {
    expect(decide(pay(), null, order, now)).toEqual({ kind: "record" });
  });
  it("captured for a gateway order we don't have: issue", () => {
    expect(decide(pay(), null, null, now).kind).toBe("unknown_order");
  });
  it("amounts differ: issue", () => {
    expect(decide(pay(), { amount: 100 }, order, now).kind).toBe("amount_mismatch");
  });
  it("refunded at Razorpay but never recorded: issue, not a payment", () => {
    expect(decide(pay({ status: "refunded" }), null, order, now).kind).toBe("refunded_unrecorded");
    expect(decide(pay({ status: "refunded" }), { amount: 159900 }, order, now)).toEqual({ kind: "ok" });
  });
  it("authorized: issue only after 30 minutes", () => {
    expect(decide(pay({ status: "authorized", createdAt: new Date(now.getTime() - 10 * 60_000) }), null, order, now)).toEqual({ kind: "ok" });
    expect(decide(pay({ status: "authorized" }), null, order, now).kind).toBe("not_captured");
  });
  it("another site's payment (shared test account) is skipped; an untagged unknown one is flagged", () => {
    expect(decide(pay({ site: "thebagstudio-mvp.vercel.app" }), null, null, now, "local")).toEqual({ kind: "ok" });
    expect(decide(pay({ site: "local" }), null, null, now, "local").kind).toBe("unknown_order");
    expect(decide(pay(), null, null, now, "local").kind).toBe("unknown_order");
  });
  it("failed or just created: nothing to do", () => {
    expect(decide(pay({ status: "failed" }), null, order, now)).toEqual({ kind: "ok" });
    expect(decide(pay({ status: "created" }), null, null, now)).toEqual({ kind: "ok" });
  });
});
