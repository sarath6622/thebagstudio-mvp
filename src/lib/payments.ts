import "server-only";
import { randomBytes } from "crypto";

/**
 * Payment gateway abstraction. The MVP ships with a DummyGateway that
 * simulates a hosted checkout page (/pay/[orderId]).
 *
 * To integrate Razorpay / Stripe / PhonePe later:
 *  1. Implement PaymentGateway (createSession → create gateway order,
 *     verify → validate signature / webhook).
 *  2. Swap `gateway` below.
 *  3. Replace the /pay page with the provider's checkout SDK.
 */
export type PaymentMethod = "UPI" | "CARD" | "NETBANKING" | "COD";

export interface PaymentGateway {
  name: string;
  createSession(order: { id: string; total: number }): Promise<{ redirectUrl: string }>;
  verify(input: { orderId: string; outcome: "success" | "failure"; method: PaymentMethod }): Promise<
    { ok: true; reference: string } | { ok: false; reason: string }
  >;
}

class DummyGateway implements PaymentGateway {
  name = "dummy";
  async createSession(order: { id: string }) {
    return { redirectUrl: `/pay/${order.id}` };
  }
  async verify({ outcome }: { outcome: "success" | "failure" }) {
    if (outcome === "failure") return { ok: false as const, reason: "Payment declined (simulated)" };
    return { ok: true as const, reference: `DUMMY_${randomBytes(6).toString("hex").toUpperCase()}` };
  }
}

export const gateway: PaymentGateway = new DummyGateway();
