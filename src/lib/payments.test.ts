import { beforeAll, describe, expect, it } from "vitest";

let DummyGateway: typeof import("./payments").DummyGateway;
beforeAll(async () => {
  process.env.AUTH_SECRET = "test-secret-for-unit-tests-only-0123456789";
  process.env.PAYMENT_PROVIDER = "dummy";
  ({ DummyGateway } = await import("./payments"));
});

const tamper = (token: string) => {
  const [data, sig] = [token.slice(0, token.lastIndexOf(".")), token.slice(token.lastIndexOf(".") + 1)];
  const body = JSON.parse(Buffer.from(data.slice(data.indexOf("_") + 1), "base64url").toString());
  body.a = 1; // pay ₹0.01 instead
  return `${data.slice(0, data.indexOf("_") + 1)}${Buffer.from(JSON.stringify(body)).toString("base64url")}.${sig}`;
};

describe("test gateway (D-053)", () => {
  it("a charged payment verifies, with amount and method from the gateway", async () => {
    const g = new DummyGateway();
    const { providerOrderId } = await g.createOrder({ orderId: "o1", amount: 159900 });
    const res = g.charge(providerOrderId, "UPI", "success");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const v = await g.verifyReturn(res.payload);
    expect(v).toMatchObject({ ok: true, payment: { amount: 159900, method: "UPI", status: "captured", providerOrderId } });
  });

  it("rejects a forged signature", async () => {
    const g = new DummyGateway();
    const { providerOrderId } = await g.createOrder({ orderId: "o1", amount: 159900 });
    const res = g.charge(providerOrderId, "CARD", "success");
    if (!res.ok) throw new Error("charge failed");
    expect(await g.verifyReturn({ ...res.payload, signature: "0".repeat(64) })).toMatchObject({ ok: false });
  });

  it("rejects a payment whose amount was edited", async () => {
    const g = new DummyGateway();
    const { providerOrderId } = await g.createOrder({ orderId: "o1", amount: 159900 });
    const res = g.charge(providerOrderId, "UPI", "success");
    if (!res.ok) throw new Error("charge failed");
    expect(await g.fetchPayment(tamper(res.payload.providerPaymentId))).toBeNull();
    expect(await g.verifyReturn({ ...res.payload, providerPaymentId: tamper(res.payload.providerPaymentId) })).toMatchObject({ ok: false });
  });

  it("rejects a payment returned against a different gateway order", async () => {
    const g = new DummyGateway();
    const a = await g.createOrder({ orderId: "o1", amount: 100 });
    const b = await g.createOrder({ orderId: "o2", amount: 100 });
    const res = g.charge(a.providerOrderId, "UPI", "success");
    if (!res.ok) throw new Error("charge failed");
    expect(await g.verifyReturn({ ...res.payload, providerOrderId: b.providerOrderId })).toMatchObject({ ok: false });
  });

  it("can't charge an order id it didn't create", () => {
    const g = new DummyGateway();
    expect(g.charge("dorder_e30.000000000000000000000000", "UPI", "success")).toMatchObject({ ok: false });
  });

  it("a failed payment has an id the gateway reports as failed", async () => {
    const g = new DummyGateway();
    const { providerOrderId } = await g.createOrder({ orderId: "o1", amount: 100 });
    const res = g.charge(providerOrderId, "NETBANKING", "failure");
    expect(res.ok).toBe(false);
    if (res.ok || !("providerPaymentId" in res)) throw new Error("expected a failed payment id");
    expect(await g.fetchPayment(res.providerPaymentId!)).toMatchObject({ status: "failed", method: "NETBANKING" });
  });

  it("webhooks: accepts a signed body, rejects a bad signature or malformed body", async () => {
    const g = new DummyGateway();
    const { providerOrderId } = await g.createOrder({ orderId: "o1", amount: 100 });
    const res = g.charge(providerOrderId, "UPI", "success");
    if (!res.ok) throw new Error("charge failed");
    const body = JSON.stringify({ id: "evt_1", event: "payment.captured", payload: { payment: { entity: { id: res.payload.providerPaymentId } } } });
    const ok = await g.parseWebhook(body, new Headers({ "x-dummy-signature": g.signWebhook(body) }));
    expect(ok).toMatchObject({ ok: true, event: { eventId: "evt_1", type: "payment.captured", payment: { amount: 100 } } });
    expect(await g.parseWebhook(body, new Headers({ "x-dummy-signature": "nope" }))).toMatchObject({ ok: false });
    const junk = "not json";
    expect(await g.parseWebhook(junk, new Headers({ "x-dummy-signature": g.signWebhook(junk) }))).toMatchObject({ ok: false });
  });

  it("test refunds go through at once and carry our refund id", async () => {
    const r = await new DummyGateway().refund("dpay_x", 5000, { reason: "test", ref: "rf_1" });
    expect(r).toMatchObject({ providerPaymentId: "dpay_x", amount: 5000, status: "processed", ref: "rf_1" });
    expect(r.providerRefundId).toMatch(/^drfnd_/);
  });
});
