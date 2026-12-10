import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

/** HMAC-SHA256, hex. Razorpay signs checkout returns and webhooks this way. */
export const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

/** Constant-time string compare (signatures). */
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
