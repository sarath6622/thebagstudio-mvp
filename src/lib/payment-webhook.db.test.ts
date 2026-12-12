import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { finishPaymentEvent, recordPaymentEvent } from "./ledger";
import { handlePaymentEvent } from "./payment-webhook";
import { dummy, makeOrder, makeProduct, pay, resetDb, stockOf } from "@/test/fixtures";

beforeEach(resetDb);

/** What /api/webhooks/razorpay does with a verified event: store it (once), process it, mark it done. */
async function deliver(event: { eventId: string; type: string; payment?: Awaited<ReturnType<typeof pay>> }) {
  const stored = await recordPaymentEvent({ provider: "dummy", eventId: event.eventId, type: event.type, payload: { id: event.eventId } });
  if (!stored) return "duplicate";
  const result = await handlePaymentEvent("dummy", event);
  await finishPaymentEvent(stored.id, { ok: true });
  return result;
}

describe("payment webhooks (real Postgres)", () => {
  it("a captured payment confirms the order; a redelivery of the same event is skipped", async () => {
    const p = await makeProduct({ stock: 3 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 1 }], held: true });
    const payment = await pay(order);
    const event = { eventId: "evt_1", type: "payment.captured", payment };

    expect(await deliver(event)).toBe("order paid");
    expect(await deliver(event)).toBe("duplicate");
    expect(await deliver({ ...event, eventId: "evt_2", type: "order.paid" })).toBe("already paid"); // the sibling event

    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
    expect(await db.payment.count()).toBe(1);
    expect(await db.paymentEvent.count()).toBe(2);
    expect(await stockOf(p.id)).toBe(2);
  });

  it("an event whose processing failed is processed again on redelivery", async () => {
    const p = await makeProduct({ stock: 3 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 1 }], held: true });
    const event = { eventId: "evt_retry", type: "payment.captured", payment: await pay(order) };
    const first = await recordPaymentEvent({ provider: "dummy", eventId: event.eventId, type: event.type, payload: {} });
    await finishPaymentEvent(first!.id, { ok: false, error: "database was down" });

    expect(await deliver(event)).toBe("order paid");
  });

  it("a failed payment marks the order PAYMENT_FAILED and keeps its stock hold", async () => {
    const p = await makeProduct({ stock: 3 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 1 }], held: true });
    const res = dummy.charge(order.gatewayOrderId!, "CARD", "failure");
    const failed = (await dummy.fetchPayment(res.providerPaymentId!))!;

    await deliver({ eventId: "evt_f", type: "payment.failed", payment: failed });

    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAYMENT_FAILED");
    expect(await stockOf(p.id)).toBe(2);
  });

  it("money for an unknown gateway order is not applied to anything", async () => {
    const res = dummy.charge((await dummy.createOrder({ orderId: "nope", amount: 500_00 })).providerOrderId, "UPI", "success");
    const payment = (await dummy.fetchPayment(res.ok ? res.payload.providerPaymentId : ""))!;

    expect(await deliver({ eventId: "evt_u", type: "payment.captured", payment })).toBe("no order for this payment");
    expect(await db.payment.count()).toBe(0);
  });
});
