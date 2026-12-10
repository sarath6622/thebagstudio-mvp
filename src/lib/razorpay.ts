import "server-only";
import Razorpay from "razorpay";
import { SITE_ID, type CheckoutParams, type NormalizedPayment, type NormalizedRefund, type PaymentGateway, type ReturnPayload } from "./payments";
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
  created_at?: number; // unix seconds
  notes?: Record<string, unknown> | unknown[];
};

type RzpRefund = { id: string; payment_id: string; amount: number | string; status: NormalizedRefund["status"]; notes?: Record<string, unknown> | unknown[] };

export function normalizeRazorpayRefund(r: RzpRefund): NormalizedRefund {
  // Razorpay sends empty notes as [] rather than {}.
  const ref = r.notes && !Array.isArray(r.notes) && typeof r.notes.refundId === "string" ? r.notes.refundId : undefined;
  return { providerRefundId: r.id, providerPaymentId: r.payment_id, amount: Number(r.amount), status: r.status, ...(ref ? { ref } : {}) };
}

/** The SDK rejects with `{ statusCode, error: { code, description } }`, not an Error. */
type RzpError = { statusCode?: number; error?: { code?: string; description?: string } };
// Sometimes only `{ statusCode }` (e.g. 404 for an unknown payment).
const STATUS_TEXT: Record<number, string> = {
  400: "Razorpay rejected the request",
  401: "Razorpay rejected the API keys",
  404: "Razorpay doesn't recognise this payment",
  429: "Razorpay is rate-limiting us; try again in a minute",
};
const describe = (e: unknown) => {
  const r = e as RzpError;
  if (r?.error?.description) return `${r.error.description} (Razorpay ${r.statusCode ?? "error"})`;
  if (typeof r?.statusCode === "number") return `${STATUS_TEXT[r.statusCode] ?? (r.statusCode >= 500 ? "Razorpay is having trouble; try again shortly" : "Razorpay error")} (${r.statusCode}).`;
  return e instanceof Error ? e.message : JSON.stringify(e);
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
    ...(p.created_at ? { createdAt: new Date(p.created_at * 1000) } : {}),
    ...(p.notes && !Array.isArray(p.notes) && typeof p.notes.site === "string" ? { site: p.notes.site } : {}),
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
      const res = await this.api.orders.create({ amount: o.amount, currency: "INR", receipt: o.number, notes: { orderId: o.orderId, site: SITE_ID } });
      return { providerOrderId: res.id };
    } catch (e) {
      throw new Error(`Could not create the Razorpay order for ${o.number}. ${describe(e)}`);
    }
  }

  ownsOrderId(id: string) {
    return /^order_[A-Za-z0-9]+$/.test(id);
  }

  checkout(o: { providerOrderId: string; amount: number }): CheckoutParams {
    return { provider: "razorpay", keyId: this.keyId, providerOrderId: o.providerOrderId, amount: o.amount, testMode: this.testMode, site: SITE_ID };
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
        ...(r?.id ? { refund: normalizeRazorpayRefund(r) } : {}),
      },
    };
  }

  /** Normal speed (5–7 working days, no extra fee). Our Refund id goes in the notes. */
  async refund(providerPaymentId: string, amount: number, opts: { reason: string; ref: string }) {
    try {
      const res = await this.api.payments.refund(providerPaymentId, { amount, speed: "normal", notes: { reason: opts.reason.slice(0, 250), refundId: opts.ref } });
      return normalizeRazorpayRefund(res as unknown as RzpRefund);
    } catch (e) {
      throw new Error(`Razorpay refused the refund: ${describe(e)}`);
    }
  }

  /** Pages through Razorpay's payment list (100 at a time, at most 5,000). */
  async listPayments(range: { from: Date; to: Date }) {
    const out: NormalizedPayment[] = [];
    const from = Math.floor(range.from.getTime() / 1000);
    const to = Math.floor(range.to.getTime() / 1000);
    try {
      for (let skip = 0; skip < 5000; skip += 100) {
        const res = await this.api.payments.all({ from, to, count: 100, skip });
        const items = res.items as unknown as RzpPayment[];
        out.push(...items.map(normalizeRazorpayPayment));
        if (items.length < 100) break;
      }
    } catch (e) {
      throw new Error(`Couldn't list Razorpay payments: ${describe(e)}`);
    }
    return out;
  }

  async listRefunds(providerPaymentId: string) {
    try {
      const res = await this.api.payments.fetchMultipleRefund(providerPaymentId, { count: 100 });
      return (res.items as unknown as RzpRefund[]).map(normalizeRazorpayRefund);
    } catch (e) {
      throw new Error(`Couldn't check earlier refunds: ${describe(e)}`);
    }
  }
}
