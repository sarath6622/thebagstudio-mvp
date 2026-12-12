import "server-only";
import { createHash, randomInt } from "crypto";
import { db } from "./db";
import { policy } from "@/data/business";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_SENDS_PER_WINDOW = 5;
const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;

const hash = (phone: string, code: string) =>
  createHash("sha256").update(`${phone}:${code}:${process.env.AUTH_SECRET}`).digest("hex");

export async function issueOtp(phone: string) {
  const now = Date.now();
  const recent = await db.otpCode.findMany({
    where: { phone, createdAt: { gt: new Date(now - OTP_SEND_WINDOW_MS) } },
    orderBy: { createdAt: "desc" },
  });
  if (recent.length >= OTP_MAX_SENDS_PER_WINDOW) {
    return { ok: false as const, error: "Too many OTP requests. Please try again in a few minutes." };
  }
  if (recent[0] && now - recent[0].createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    return { ok: false as const, error: "Please wait a few seconds before requesting another OTP." };
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // Invalidate older codes so only the latest works.
  await db.otpCode.updateMany({ where: { phone, consumed: false }, data: { consumed: true } });
  await db.otpCode.create({
    data: { phone, codeHash: hash(phone, code), expiresAt: new Date(now + OTP_TTL_MS) },
  });
  return { ok: true as const, code };
}

/**
 * @param opts.allowAdminPin  Demo mode only: also accept ADMIN_DEMO_PIN for admin phones.
 *   On-screen OTPs are hidden for admins in production, so this is how the owner
 *   logs in during client demos without real SMS. Still requires a fresh OTP request
 *   and counts toward the attempt limit. Remove once real SMS is live.
 */
export async function verifyOtp(phone: string, code: string, opts: { allowAdminPin?: boolean } = {}) {
  const otp = await db.otpCode.findFirst({
    where: { phone, consumed: false },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt < new Date()) return { ok: false as const, error: "OTP expired. Please request a new one." };
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return { ok: false as const, error: "Too many wrong attempts. Request a new OTP." };
  const pin = process.env.ADMIN_DEMO_PIN;
  const pinOk = !!opts.allowAdminPin && process.env.LAUNCHED !== "true" && !!pin && /^\d{6}$/.test(pin) && code === pin; // never once launched (D-063)
  if (otp.codeHash !== hash(phone, code) && !pinOk) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false as const, error: "Incorrect OTP. Please try again." };
  }
  await db.otpCode.update({ where: { id: otp.id }, data: { consumed: true } });
  return { ok: true as const };
}

/** Delete login-code records older than `policy.retention.loginRecordDays` (daily cron; D-081). */
export async function pruneOtpCodes() {
  const cutoff = new Date(Date.now() - policy.retention.loginRecordDays * 86_400_000);
  return (await db.otpCode.deleteMany({ where: { createdAt: { lt: cutoff } } })).count;
}
