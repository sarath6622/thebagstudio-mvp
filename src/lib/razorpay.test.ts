import { createHmac } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";

let RazorpayGateway: typeof import("./razorpay").RazorpayGateway;
let normalizeRazorpayPayment: typeof import("./razorpay").normalizeRazorpayPayment;
const SECRET = "test_key_secret_for_unit_tests";
const WEBHOOK_SECRET = "test_webhook_secret";
const sign = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

beforeAll(async () => {
  process.env.AUTH_SECRET = "test-secret-for-unit-tests-only-0123456789";
  process.env.PAYMENT_PROVIDER = "dummy"; // the module-level gateway; we build RazorpayGateway ourselves
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  ({ RazorpayGateway, normalizeRazorpayPayment } = await import("./razorpay"));
});

describe("Razorpay gateway (D-055)", () => {
  it("checkout params carry the key id only, never the secret", () => {
    const params = new RazorpayGateway().checkout({ providerOrderId: "order_ABC123", amount: 159900 });
    expect(params).toEqual({ provider: "razorpay", keyId: "rzp_test_unit", providerOrderId: "order_ABC123", amount: 159900, testMode: true, site: "local" });
    expect(JSON.stringify(params)).not.toContain(SECRET);
  });

  it("rejects a return whose signature doesn't match (before asking Razorpay)", async () => {
    const g = new RazorpayGateway();
    const forged = await g.verifyReturn({ providerOrderId: "order_A", providerPaymentId: "pay_B1234567", signature: sign("wrong", "order_A|pay_B1234567") });
    expect(forged).toEqual({ ok: false, reason: "Invalid payment signature." });
    // A real signature for another order doesn't carry over either.
    const swapped = await g.verifyReturn({ providerOrderId: "order_X", providerPaymentId: "pay_B1234567", signature: sign(SECRET, "order_A|pay_B1234567") });
    expect(swapped.ok).toBe(false);
  });

  it("knows its own order ids", () => {
    const g = new RazorpayGateway();
    expect(g.ownsOrderId("order_Pq8sK2jX1aBcDe")).toBe(true);
    expect(g.ownsOrderId("dorder_eyJvIjoiMSJ9.abc")).toBe(false);
  });

  it("normalises payments; only INR counts", () => {
    const base = { id: "pay_1", order_id: "order_1", amount: 159900, currency: "INR", method: "upi", status: "captured" as const };
    expect(normalizeRazorpayPayment(base)).toEqual({ providerPaymentId: "pay_1", providerOrderId: "order_1", amount: 159900, method: "UPI", status: "captured" });
    expect(normalizeRazorpayPayment({ ...base, currency: "USD" }).amount).toBe(-1);
    expect(normalizeRazorpayPayment({ ...base, status: "failed", error_description: "Bank declined" })).toMatchObject({ status: "failed", error: "Bank declined" });
  });

  it("webhooks: signed body accepted, tampered or unsigned refused", async () => {
    const g = new RazorpayGateway();
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_9", order_id: "order_9", amount: 5000, currency: "INR", method: "card", status: "captured" } } },
    });
    const headers = (sig: string) => new Headers({ "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_1" });
    const ok = await g.parseWebhook(body, headers(sign(WEBHOOK_SECRET, body)));
    expect(ok).toMatchObject({ ok: true, event: { eventId: "evt_1", type: "payment.captured", payment: { amount: 5000, method: "CARD" } } });
    expect((await g.parseWebhook(body.replace("5000", "1"), headers(sign(WEBHOOK_SECRET, body)))).ok).toBe(false);
    expect((await g.parseWebhook(body, headers(""))).ok).toBe(false);
    expect((await g.parseWebhook(body, headers(sign(SECRET, body)))).ok).toBe(false); // key secret is not the webhook secret
  });

  it("webhooks: refund events carry the refund", async () => {
    const g = new RazorpayGateway();
    const body = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_1", payment_id: "pay_1", amount: 5000, status: "processed" } } } });
    const res = await g.parseWebhook(body, new Headers({ "x-razorpay-signature": sign(WEBHOOK_SECRET, body), "x-razorpay-event-id": "evt_2" }));
    expect(res).toMatchObject({ ok: true, event: { type: "refund.processed", refund: { providerRefundId: "rfnd_1", providerPaymentId: "pay_1", amount: 5000, status: "processed" } } });
  });

  it("webhooks: no event id header, no processing", async () => {
    const g = new RazorpayGateway();
    const body = JSON.stringify({ event: "payment.captured", payload: {} });
    expect((await g.parseWebhook(body, new Headers({ "x-razorpay-signature": sign(WEBHOOK_SECRET, body) }))).ok).toBe(false);
  });
});
