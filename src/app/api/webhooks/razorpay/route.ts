import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { gateway } from "@/lib/payments";
import { finishPaymentEvent, recordPaymentEvent } from "@/lib/ledger";
import { handlePaymentEvent } from "@/lib/payment-webhook";
import { log, requestIdFrom } from "@/lib/log";
import { alert } from "@/lib/alerts";

export const dynamic = "force-dynamic";

const MAX_BODY = 512 * 1024;

/**
 * Razorpay webhook (D-056). Confirms payments even when the customer closes the tab before returning.
 * No login: the HMAC signature (RAZORPAY_WEBHOOK_SECRET) is its only auth, checked on the raw body.
 * Every event is stored first (PaymentEvent, unique per event id): a redelivery of a processed event is
 * answered 200 and skipped. A processing error answers 500 so Razorpay retries (it retries for 24h).
 * Register in the Razorpay dashboard: Account & Settings → Webhooks → https://<site>/api/webhooks/razorpay,
 * events payment.captured, payment.failed, order.paid, refund.processed, refund.failed.
 */
export async function POST(req: Request) {
  if (gateway.name !== "razorpay") return NextResponse.json({ error: "Razorpay is not enabled" }, { status: 404 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: "too large" }, { status: 413 });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "too large" }, { status: 413 });
  const requestId = requestIdFrom(req.headers);
  const parsed = await gateway.parseWebhook(raw, req.headers);
  if (!parsed.ok) {
    // A bad signature is either a forgery or a wrong RAZORPAY_WEBHOOK_SECRET (then every payment webhook fails): tell the owner.
    if (/signature|SECRET/.test(parsed.reason)) await alert("webhook_signature", "A payment webhook was refused: check RAZORPAY_WEBHOOK_SECRET matches the Razorpay dashboard.", { reason: parsed.reason, requestId });
    else log.warn("payments", "webhook refused", { reason: parsed.reason, requestId });
    return NextResponse.json({ error: "invalid webhook" }, { status: 400 });
  }
  const { event } = parsed;

  const stored = await recordPaymentEvent({ provider: gateway.name, eventId: event.eventId, type: event.type, payload: JSON.parse(raw) as Prisma.InputJsonValue });
  if (!stored) return NextResponse.json({ ok: true, duplicate: true });

  try {
    const result = await handlePaymentEvent(gateway.name, event);
    await finishPaymentEvent(stored.id, { ok: true });
    log.info("payments", "webhook processed", { eventId: event.eventId, type: event.type, result, requestId });
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await alert("webhook_failed", "A payment webhook couldn't be processed; Razorpay will retry it.", { eventId: event.eventId, type: event.type, requestId, error: message });
    await finishPaymentEvent(stored.id, { ok: false, error: message }).catch(() => {});
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
