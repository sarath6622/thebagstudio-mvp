import "server-only";
import { istDayStart, istYmd } from "./dates";
import { ipNetwork } from "./client-ip";
import { hitKey, limitPer, peekKey, waitText } from "./rate-limit";
import { alert } from "./alerts";
import { log } from "./log";

/**
 * Limits on login codes (D-062, plan P2.4), on top of the per-phone ones in otp.ts (5 per 15 min, 30 s apart).
 * Each SMS costs money, and "SMS pumping" bots request codes for many numbers to run up the bill:
 * - per IP address: 10 codes an hour, 30 a day;
 * - per network (/24, or /64 for IPv6): 60 an hour, so hopping between neighbouring addresses doesn't help;
 * - the whole store: OTP_DAILY_CAP codes a day (default 300). Admin numbers are exempt so the shop can
 *   always get in; hitting it shows a banner on the admin dashboard.
 * - checking codes: 30 tries per IP per 15 minutes (each code also allows only 5 wrong tries).
 * Indian mobile networks share addresses (carrier NAT), which is why the per-IP numbers aren't lower.
 */

const HOUR = 3600;
const PER_IP_HOUR = 10;
const PER_IP_DAY = 30;
const PER_NETWORK_HOUR = 60;
const VERIFY_PER_IP_15MIN = 30;

export const otpDailyCap = () => {
  const n = Number(process.env.OTP_DAILY_CAP);
  return Number.isInteger(n) && n > 0 ? n : 300;
};

const globalKey = (now = new Date()) => `otp-send:global:${istYmd(now)}`;

type Verdict = { ok: true } | { ok: false; error: string };

export async function checkSendLimits(ip: string | null): Promise<Verdict> {
  if (!ip) return { ok: true };
  const results = await Promise.all([
    limitPer("otp-send:ip-hour", ip, PER_IP_HOUR, HOUR),
    limitPer("otp-send:ip-day", ip, PER_IP_DAY, 24 * HOUR),
    limitPer("otp-send:net-hour", ipNetwork(ip), PER_NETWORK_HOUR, HOUR),
  ]);
  const refused = results.find((r) => !r.ok);
  if (refused) {
    log.warn("otp", "send refused for this network", { ip, count: refused.count, limit: refused.limit });
    return { ok: false, error: `Too many login codes from this network. Please try again in ${waitText(refused.retryAfterSec)}.` };
  }
  return { ok: true };
}

/** Counts one SMS against the store's daily cap; call right before sending. Staff are counted but never refused. */
export async function countDailySend(staff: boolean): Promise<Verdict> {
  const now = new Date();
  const nextMidnight = new Date(istDayStart(istYmd(now)).getTime() + 24 * HOUR * 1000);
  const r = await hitKey(globalKey(now), otpDailyCap(), nextMidnight);
  if (r.ok || staff) return { ok: true };
  if (r.count === r.limit + 1) await alert("otp_cap", `The store sent its ${r.limit} login codes for today (OTP_DAILY_CAP). Customers can't log in until midnight India time; staff still can.`, { count: r.limit });
  return { ok: false, error: "We can't send login codes right now. Please try again later today." };
}

export async function checkVerifyLimit(ip: string | null): Promise<Verdict> {
  if (!ip) return { ok: true };
  const r = await limitPer("otp-verify:ip", ip, VERIFY_PER_IP_15MIN, 15 * 60);
  return r.ok ? { ok: true } : { ok: false, error: `Too many attempts. Please try again in ${waitText(r.retryAfterSec)}.` };
}

/** For the admin dashboard: codes sent today and the cap. */
export async function otpSendsToday() {
  return { sent: await peekKey(globalKey()), cap: otpDailyCap() };
}
