import "server-only";
import { log, type LogFields } from "./log";
import { hitKey } from "./rate-limit";
import { scrubText } from "./redact";

/**
 * Alerts to the shop owner (D-071, plan P3.1): problems that need a person, usually about money.
 * Each alert goes to three places:
 * 1. the server log, as an error line with `"alert":"<kind>"` (searchable in Vercel);
 * 2. Sentry (when NEXT_PUBLIC_SENTRY_DSN is set), one issue per kind, tagged `alert`: a Sentry alert rule on
 *    that tag emails the owner (setup: docs/context/monitoring-setup.md);
 * 3. a chat message to ALERT_WEBHOOK_URL when set (Telegram bot, Slack, Discord or Google Chat), at most one
 *    per kind every 30 minutes so an attack or an outage can't flood the owner's phone. Later ones in the
 *    window are still in the log and Sentry.
 * Never throws: an alert can't break the payment or login it reports on.
 * "5xx spikes" aren't sent from here: every unhandled server error reaches Sentry (instrumentation.ts) and a
 * Sentry alert rule on error volume covers them.
 */

export type AlertKind =
  | "webhook_signature" // a webhook with a bad signature (or no webhook secret set): misconfiguration or forgery
  | "webhook_failed" // a signed webhook we couldn't process (Razorpay retries it)
  | "payment_mismatch" // money paid that doesn't fit the order (wrong amount, other order's payment, unknown order)
  | "auto_refund" // a payment the order couldn't take, refunded automatically (paid twice, cancelled order…)
  | "refund_failed" // a refund the gateway refused or we couldn't send
  | "reconciliation" // the daily payment check found problems, or couldn't run
  | "sms_failed" // the SMS provider refused or failed to send a login code
  | "otp_cap"; // the store-wide daily login-code limit was reached: customers can't log in

const WINDOW_SEC = 30 * 60;

export const alertLabel: Record<AlertKind, string> = {
  webhook_signature: "Payment webhook refused",
  webhook_failed: "Payment webhook failed",
  payment_mismatch: "Payment doesn't match an order",
  auto_refund: "Payment refunded automatically",
  refund_failed: "Refund not sent",
  reconciliation: "Payment check found problems",
  sms_failed: "Login code SMS failed",
  otp_cap: "Login codes paused",
};

export async function alert(kind: AlertKind, message: string, fields: LogFields = {}): Promise<void> {
  log.error("alert", message, { alert: kind, ...fields });
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    const n = Math.floor(Date.now() / (WINDOW_SEC * 1000));
    const slot = await hitKey(`alert:${kind}:${n}`, 1, new Date((n + 1) * WINDOW_SEC * 1000));
    if (!slot.ok) return;
    await sendToChat(url, chatText(kind, message, fields));
  } catch (e) {
    log.warn("alert", "couldn't send the alert message", { alert: kind, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Plain text for a phone notification: what happened, where, and the useful ids. No personal data. */
export function chatText(kind: AlertKind, message: string, fields: LogFields = {}, site = siteLabel()): string {
  const ids = ["orderNumber", "paymentId", "eventId", "count"]
    .filter((k) => fields[k] !== undefined && fields[k] !== null)
    .map((k) => `${k}: ${String(fields[k])}`);
  return scrubText([`⚠️ ${alertLabel[kind]} (${site})`, message, ...ids].join("\n"));
}

const siteLabel = () => process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.VERCEL_PROJECT_PRODUCTION_URL || "local";

/** Body by service: Discord wants `content`; Slack, Telegram (sendMessage?chat_id=…) and Google Chat want `text`. */
export function chatBody(url: string, text: string) {
  return new URL(url).hostname.endsWith("discord.com") ? { content: text } : { text };
}

async function sendToChat(url: string, text: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(chatBody(url, text)),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`chat webhook answered ${res.status}`);
}
