import "server-only";
import { randomBytes } from "crypto";
import { hmac, safeEqual } from "./signing";
import { RazorpayGateway } from "./razorpay";

export { safeEqual };

/**
 * Payment gateway abstraction (D-053). Shaped after Razorpay, the real gateway (plan P1):
 *
 *   1. `createOrder` when the payment page first opens → a gateway order id we store on `Order.gatewayOrderId`
 *      (src/lib/gateway-order.ts). `checkout` gives the params the browser checkout needs.
 *   2. The browser checkout returns `{ providerOrderId, providerPaymentId, signature }`. `verifyReturn` checks the
 *      signature AND asks the gateway for the payment (`fetchPayment`) so the amount and status come from the
 *      gateway, never from the browser. Only then does `markOrderPaid` run.
 *   3. `parseWebhook` verifies and normalises a webhook (P1.3). `refund` sends a refund (P1.4).
 *
 * The test gateway ("dummy") follows the same contract: it signs its own payments with a server secret, so
 * a browser can't fake a successful payment, and the same verify path runs as for real money.
 * Choose with env PAYMENT_PROVIDER = dummy (default) | razorpay.
 */

export type PaymentMethod = "UPI" | "CARD" | "NETBANKING" | "COD";

/**
 * Which deployment took a payment (D-058). Sent with every Razorpay checkout so the daily payment check can
 * skip payments made by another site sharing the same Razorpay account (QA and local dev share test keys).
 */
export const SITE_ID = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "local";
export type OnlineMethod = Exclude<PaymentMethod, "COD">;

/** What the browser needs to open checkout. Only Razorpay's key id is sent, never its secret. */
export type CheckoutParams =
  | { provider: "dummy"; providerOrderId: string; amount: number }
  | { provider: "razorpay"; keyId: string; providerOrderId: string; amount: number; testMode: boolean; site: string };

/** What the browser checkout hands back after a successful payment (Razorpay's handler response). */
export type ReturnPayload = { providerOrderId: string; providerPaymentId: string; signature: string };

export type NormalizedPayment = {
  providerPaymentId: string;
  providerOrderId: string;
  /** paise */
  amount: number;
  method: OnlineMethod | string;
  /** Only "captured" means the money is ours. */
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  error?: string;
  /** When the payment was made at the gateway (when known). */
  createdAt?: Date;
  /** SITE_ID of the deployment whose checkout took it (Razorpay notes), when known. */
  site?: string;
};

export type NormalizedRefund = {
  providerRefundId: string;
  providerPaymentId: string;
  /** paise */
  amount: number;
  status: "pending" | "processed" | "failed";
  /** Our Refund row id, sent to the gateway in the refund's notes (matches a webhook or retry to our row). */
  ref?: string;
};

export type NormalizedEvent = { eventId: string; type: string; payment?: NormalizedPayment; refund?: NormalizedRefund };

export interface PaymentGateway {
  name: "dummy" | "razorpay";
  createOrder(o: { orderId: string; number: string; amount: number }): Promise<{ providerOrderId: string }>;
  /** Whether a stored gateway order id was made by this gateway (not left over from another one). */
  ownsOrderId(providerOrderId: string): boolean;
  /** Params for the browser checkout of an order that already has a gateway order. */
  checkout(o: { providerOrderId: string; amount: number }): CheckoutParams;
  verifyReturn(p: ReturnPayload): Promise<{ ok: true; payment: NormalizedPayment } | { ok: false; reason: string }>;
  parseWebhook(rawBody: string, headers: Headers): Promise<{ ok: true; event: NormalizedEvent } | { ok: false; reason: string }>;
  fetchPayment(providerPaymentId: string): Promise<NormalizedPayment | null>;
  /** Send a refund (paise). `ref` is our Refund id, stored with the gateway so a retry or webhook can find it. */
  refund(providerPaymentId: string, amount: number, opts: { reason: string; ref: string }): Promise<NormalizedRefund>;
  /** Refunds the gateway has for a payment (used before sending, so a retry never refunds twice). */
  listRefunds(providerPaymentId: string): Promise<NormalizedRefund[]>;
  /** Every payment made at the gateway between two times (the daily payment check, D-058). */
  listPayments(range: { from: Date; to: Date }): Promise<NormalizedPayment[]>;
}

// ── helpers ────────────────────────────────────────────────────────────────

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const unb64 = <T>(s: string): T | null => {
  try {
    return JSON.parse(Buffer.from(s, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
};

// ── test gateway ───────────────────────────────────────────────────────────

type DummyOrder = { o: string; a: number }; // our order id, amount
type DummyPayment = { po: string; a: number; m: string; s: NormalizedPayment["status"]; n: string };

/**
 * Stateless test gateway. Its order and payment ids are signed tokens that carry their own data, so
 * `fetchPayment` works on any server instance without a database, and nothing can be altered without
 * the secret. The secret is derived from AUTH_SECRET.
 */
export class DummyGateway implements PaymentGateway {
  name = "dummy" as const;

  private get secret() {
    const s = process.env.AUTH_SECRET;
    if (!s) throw new Error("AUTH_SECRET is not set");
    return `dummy-gateway:${s}`;
  }
  private sign(prefix: string, body: object) {
    const data = `${prefix}${b64(body)}`;
    return `${data}.${hmac(this.secret, data).slice(0, 24)}`;
  }
  private open<T>(prefix: string, token: string): T | null {
    const dot = token.lastIndexOf(".");
    if (!token.startsWith(prefix) || dot < 0) return null;
    const data = token.slice(0, dot);
    if (!safeEqual(token.slice(dot + 1), hmac(this.secret, data).slice(0, 24))) return null;
    return unb64<T>(data.slice(prefix.length));
  }

  async createOrder(o: { orderId: string; amount: number }) {
    return { providerOrderId: this.sign("dorder_", { o: o.orderId, a: o.amount } satisfies DummyOrder) };
  }

  ownsOrderId(id: string) {
    return id.startsWith("dorder_");
  }

  checkout(o: { providerOrderId: string; amount: number }): CheckoutParams {
    return { provider: "dummy", providerOrderId: o.providerOrderId, amount: o.amount };
  }

  /** The test gateway's "payment server": what Razorpay does when the customer pays. Called by the test checkout page. */
  charge(providerOrderId: string, method: OnlineMethod, outcome: "success" | "failure") {
    const order = this.open<DummyOrder>("dorder_", providerOrderId);
    if (!order) return { ok: false as const, error: "Unknown payment order." };
    const status = outcome === "success" ? "captured" : "failed";
    const providerPaymentId = this.sign("dpay_", { po: providerOrderId, a: order.a, m: method, s: status, n: randomBytes(4).toString("hex") } satisfies DummyPayment);
    if (status === "failed") return { ok: false as const, providerPaymentId, error: "Payment declined (simulated)" };
    // Same signature scheme as Razorpay: HMAC(order_id + "|" + payment_id).
    return { ok: true as const, payload: { providerOrderId, providerPaymentId, signature: hmac(this.secret, `${providerOrderId}|${providerPaymentId}`) } };
  }

  async verifyReturn(p: ReturnPayload) {
    if (!safeEqual(p.signature, hmac(this.secret, `${p.providerOrderId}|${p.providerPaymentId}`))) return { ok: false as const, reason: "Invalid payment signature." };
    const payment = await this.fetchPayment(p.providerPaymentId);
    if (!payment || payment.providerOrderId !== p.providerOrderId) return { ok: false as const, reason: "Payment not found." };
    return { ok: true as const, payment };
  }

  async fetchPayment(providerPaymentId: string): Promise<NormalizedPayment | null> {
    const p = this.open<DummyPayment>("dpay_", providerPaymentId);
    if (!p) return null;
    return { providerPaymentId, providerOrderId: p.po, amount: p.a, method: p.m, status: p.s, ...(p.s === "failed" ? { error: "Payment declined (simulated)" } : {}) };
  }

  /** Webhook: body signed with HMAC-SHA256 in `x-dummy-signature`, shaped like Razorpay's `{ id, event, payload.payment.entity }`. */
  async parseWebhook(rawBody: string, headers: Headers) {
    const sig = headers.get("x-dummy-signature") ?? "";
    if (!safeEqual(sig, hmac(this.secret, rawBody))) return { ok: false as const, reason: "Invalid webhook signature." };
    let body: { id?: string; event?: string; payload?: { payment?: { entity?: { id?: string } } } };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return { ok: false as const, reason: "Malformed webhook." };
    }
    if (!body?.id || !body.event) return { ok: false as const, reason: "Malformed webhook." };
    const pid = body.payload?.payment?.entity?.id;
    const payment = pid ? await this.fetchPayment(pid) : null;
    return { ok: true as const, event: { eventId: body.id, type: body.event, ...(payment ? { payment } : {}) } };
  }

  /** Sign a webhook body the way this gateway would (tests, local tooling). */
  signWebhook(rawBody: string) {
    return hmac(this.secret, rawBody);
  }

  /** Test money: refunds go through at once. Stateless, so it remembers none (listRefunds is empty). */
  async refund(providerPaymentId: string, amount: number, opts: { reason: string; ref: string }): Promise<NormalizedRefund> {
    return { providerRefundId: `drfnd_${randomBytes(8).toString("hex")}`, providerPaymentId, amount, status: "processed", ref: opts.ref };
  }

  async listRefunds(): Promise<NormalizedRefund[]> {
    return [];
  }

  /** Stateless: it keeps no record of payments, so there is nothing to check against. */
  async listPayments(): Promise<NormalizedPayment[]> {
    return [];
  }
}

// ── selection ──────────────────────────────────────────────────────────────

function pick(): PaymentGateway {
  const provider = (process.env.PAYMENT_PROVIDER ?? "dummy").toLowerCase();
  if (provider === "dummy") {
    if (process.env.LAUNCHED === "true") throw new Error("PAYMENT_PROVIDER must be razorpay once LAUNCHED=true"); // D-063
    return new DummyGateway();
  }
  if (provider === "razorpay") return new RazorpayGateway();
  throw new Error(`Unknown PAYMENT_PROVIDER "${provider}"`);
}

export const gateway: PaymentGateway = pick();

/** The test gateway, only when it's the active one (the test checkout page and its actions need it). */
export const dummyGateway = (): DummyGateway | null => (gateway instanceof DummyGateway ? gateway : null);
