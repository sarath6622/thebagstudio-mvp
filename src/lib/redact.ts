/**
 * Personal data scrubbing for logs and error reports (D-071, plan P3.1). Pure and runtime-agnostic: used by
 * the logger (lib/log.ts) and by Sentry's beforeSend on the server, edge and browser (lib/sentry-scrub.ts).
 *
 * Rules: never write login codes, tokens, secrets, cookies, addresses or emails; phone numbers keep only
 * their last 4 digits (+91******3210), enough to tell customers apart when a shop owner asks about one.
 */

/** Keys whose values are dropped whatever they hold. Matched against the whole key, case-insensitive. */
const SECRET_KEY =
  /(otp|^code$|codes?hash|token|secret|password|passwd|authorization|cookie|signature|api[-_]?key|^pin$|demo[-_]?pin|totp|session|^dsn$)/i;
/** Keys that are personal (address, email, name…): dropped. */
const PERSONAL_KEY = /(address|^line[12]$|street|landmark|email|fullname|customername|recipient)/i; // not plain "name": Sentry contexts use it for browser/OS names
/** Keys that hold a phone number: masked, not dropped. */
const PHONE_KEY = /(phone|mobile|msisdn)/i;

export const REDACTED = "[redacted]";

/** Indian mobile numbers in free text: +91 98765 43210, 919876543210, 09876543210, 9876543210. */
const PHONE_RE = /(?<![\w+])(?:\+?91[\s-]?|0)?([6-9]\d{4})[\s-]?(\d{5})(?!\w)/g;
const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** "+91******3210": keeps the last 4 digits. */
export function maskPhoneForLog(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `+91******${digits.slice(-4)}`;
}

/** Masks phone numbers and removes emails inside any text (log messages, error messages, URLs). */
export function scrubText(text: string): string {
  return text.replace(EMAIL_RE, "[email]").replace(PHONE_RE, (_m, a: string, b: string) => maskPhoneForLog(a + b));
}

/** A deep copy with secrets and personal fields removed and phones masked. Safe on cycles and huge values. */
export function redact<T>(value: T, depth = 0, seen: WeakSet<object> = new WeakSet()): T {
  return walk(value, undefined, depth, seen) as T;
}

function walk(value: unknown, key: string | undefined, depth: number, seen: WeakSet<object>): unknown {
  if (key !== undefined) {
    if (SECRET_KEY.test(key) || PERSONAL_KEY.test(key)) return value == null ? value : REDACTED;
    if (PHONE_KEY.test(key) && (typeof value === "string" || typeof value === "number")) return maskPhoneForLog(String(value));
  }
  if (typeof value === "string") return scrubText(value.length > 4000 ? value.slice(0, 4000) + "…" : value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (value instanceof Error) return { name: value.name, message: scrubText(value.message) };
  if (seen.has(value)) return "[circular]";
  if (depth > 8) return "[deep]";
  seen.add(value);
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => walk(v, undefined, depth + 1, seen));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = walk(v, k, depth + 1, seen);
  return out;
}
