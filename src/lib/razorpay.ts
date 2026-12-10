import "server-only";
import Razorpay from "razorpay";
import type { CheckoutParams, NormalizedPayment, NormalizedRefund, PaymentGateway, ReturnPayload } from "./payments";
import { hmac, safeEqual } from "./signing";

/**
 * Razorpay (plan P1, D-055). Keys come from env and never reach the browser except the key id:
 * RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET (webhooks, P1.3).
 * Test keys (rzp_test_…) take test payments only; live keys come at launch (P5.5).
 *
 * Amounts are paise both here and at Razorpay. Payments must be auto-captured (the dashboard default):
 * an "authorized" payment is not treated as paid.
 */

type RzpPayment = {
  id: string;
  order_id: string;
  amount: number | string;
  currency: string;
  method: string;
  status: NormalizedPayment["status"];
  error_description?: string | null;
};

type RzpRefund = { id: string; payment_id: string; amount: number | string; status: NormalizedRefund["status"] };

/** The SDK rejects with `{ statusCode, error: { code, description } }`, not an Error. */
type RzpError = { statusCode?: number; error?: { code?: string; description?: string } };
const describe = (e: unknown) => {
  const r = e as RzpError;
  return r?.error?.description ? `Razorpay ${r.statusCode ?? ""}: ${r.error.description}` : e instanceof Error ? e.message : String(e);
};

const METHOD: Record<string, string> = { upi: "UPI", card: "CARD", netbanking: "NETBANKING", wallet: "WALLET", emi: "EMI", paylater: "PAYLATER" };

export function normalizeRazorpayPayment(p: RzpPayment): NormalizedPayment {
  return {
    providerPaymentId: p.id,
    providerOrderId: p.order_id,
    // Only INR is accepted; anything else can never match an order total.
    amount: p.currency === "INR" ? Number(p.amount) : -1,
    method: METHOD[p.method] ?? p.method?.toUpperCase() ?? "ONLINE",
    status: p.status,
    ...(p.status === "failed" ? { error: p.error_description ?? "Payment failed" } : {}),
  };
}

export class RazorpayGateway implements PaymentGateway {
  name = "razorpay" as const;
  private keyId: string;
  private keySecret: string;
  private api: Razorpay;

  constructor() {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("PAYMENT_PROVIDER=razorpay needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET");
    this.keyId = keyId;
    this.keySecret = keySecret;
    this.api = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }

  /** Test keys: shown on the payment page so nobody mistakes a test payment for a real one. */
  get testMode() {
    return this.keyId.startsWith("rzp_test_");
  }

  async createOrder(o: { orderId: string; number: string; amount: number }) {
    try {
      const res = await this.api.orders.create({ amount: o.amount, currency: "INR", receipt: o.number, notes: { orderId: o.orderId } });
      return { providerOrderId: res.id };
    } catch (e) {
      throw new Error(`Could not create the Razorpay order for ${o.number}. ${describe(e)}`);
    }
  }

  ownsOrderId(id: string) {
    return /^order_[A-Za-z0-9]+$/.test(id);
  }

  checkout(o: { providerOrderId: string; amount: number }): CheckoutParams {
    return { provider: "razorpay", keyId: this.keyId, providerOrderId: o.providerOrderId, amount: o.amount, testMode: this.testMode };
  }

  /** Signature = HMAC_SHA256(order_id + "|" + payment_id, key secret). Then the amount and status come from Razorpay itself. */
  async verifyReturn(p: ReturnPayload) {
    if (!safeEqual(p.signature, hmac(this.keySecret, `${p.providerOrderId}|${p.providerPaymentId}`))) {
      return { ok: false as const, reason: "Invalid payment signature." };
    }
    const payment = await this.fetchPayment(p.providerPaymentId);
    if (!payment || payment.providerOrderId !== p.providerOrderId) return { ok: false as const, reason: "Payment not found." };
    return { ok: true as const, payment };
  }

  async fetchPayment(providerPaymentId: string): Promise<NormalizedPayment | null> {
    if (!/^pay_[A-Za-z0-9]{6,40}$/.test(providerPaymentId)) return null;
    try {
      return normalizeRazorpayPayment((await this.api.payments.fetch(providerPaymentId)) as unknown as RzpPayment);
    } catch (e) {
      if ((e as RzpError)?.statusCode === 400 || (e as RzpError)?.statusCode === 404) return null; // no such payment
      throw new Error(`Could not fetch Razorpay payment ${providerPaymentId}. ${describe(e)}`);
    }
  }

  /** Webhook (P1.3): `X-Razorpay-Signature` = HMAC_SHA256(raw body, webhook secret). Event id from `X-Razorpay-Event-Id`. */
  async parseWebhook(rawBody: string, headers: Headers) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return { ok: false as const, reason: "RAZORPAY_WEBHOOK_SECRET is not set." };
    if (!safeEqual(headers.get("x-razorpay-signature") ?? "", hmac(secret, rawBody))) return { ok: false as const, reason: "Invalid webhook signature." };
    let body: { event?: string; payload?: { payment?: { entity?: RzpPayment }; refund?: { entity?: RzpRefund } } };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return { ok: false as const, reason: "Malformed webhook." };
    }
    const eventId = headers.get("x-razorpay-event-id");
    if (!eventId || !body?.event) return { ok: false as const, reason: "Malformed webhook." };
    const entity = body.payload?.payment?.entity;
    const r = body.payload?.refund?.entity;
    return {
      ok: true as const,
      event: {
        eventId,
        type: body.event,
        ...(entity?.id ? { payment: normalizeRazorpayPayment(entity) } : {}),
        ...(r?.id ? { refund: { providerRefundId: r.id, providerPaymentId: r.payment_id, amount: Number(r.amount), status: r.status } } : {}),
      },
    };
  }

  async refund(providerPaymentId: string, amount: number, note: string) {
    try {
      const res = await this.api.payments.refund(providerPaymentId, { amount, notes: { reason: note.slice(0, 250) } });
      return { providerRefundId: res.id };
    } catch (e) {
      throw new Error(`Could not refund Razorpay payment ${providerPaymentId}. ${describe(e)}`);
    }
  }
}
