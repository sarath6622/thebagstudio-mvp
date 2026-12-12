"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { normalizePhone, isAdminPhone, maskPhone } from "@/lib/phone";
import { issueOtp, verifyOtp } from "@/lib/otp";
import { sms, otpDevMode } from "@/lib/sms";
import { POLICY_VERSION } from "@/data/business";
import { endSession, getSession, requireUser, revokeSessions, startSession } from "@/lib/auth";
import { mergeGuestCart } from "@/lib/cart";
import { isAdminRole } from "@/lib/roles";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/client-ip";
import { verifyTurnstile } from "@/lib/turnstile";
import { checkSendLimits, checkVerifyLimit, countDailySend } from "@/lib/otp-limits";
import { alert } from "@/lib/alerts";

/**
 * Admins live in the database (D-060). ADMIN_PHONES only seeds the first owner: while the store has no
 * owner, the first of those numbers to log in becomes it. After that the owner adds and removes admins
 * from the admin panel, and the env list does nothing.
 */
async function ownerBootstrap(phone: string) {
  return isAdminPhone(phone) && (await db.user.count({ where: { role: "OWNER" } })) === 0;
}

/** Admin or owner now, or about to become the owner (for the demo-mode PIN and hiding on-screen codes). */
async function isStaffPhone(phone: string) {
  const u = await db.user.findUnique({ where: { phone }, select: { role: true } });
  return isAdminRole(u?.role) || (await ownerBootstrap(phone));
}

export type OtpRequestResult =
  | { ok: true; phone: string; masked: string; devCode?: string }
  | { ok: false; error: string };

/**
 * Send a login code. Checks, cheapest first (D-062): Indian mobile number → CAPTCHA (when configured) →
 * per-IP / per-network limits → per-phone limits (otp.ts) → the store's daily SMS cap → send.
 */
export async function requestOtp(rawPhone: string, captchaToken?: string): Promise<OtpRequestResult> {
  if (typeof rawPhone !== "string" || rawPhone.length > 20) return { ok: false, error: "Enter a valid 10-digit Indian mobile number." };
  if (typeof captchaToken !== "string") captchaToken = undefined;
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: "Enter a valid 10-digit Indian mobile number." };
  const ip = clientIp(await headers());
  const human = await verifyTurnstile(captchaToken, ip);
  if (!human.ok) return human;
  const byIp = await checkSendLimits(ip);
  if (!byIp.ok) return byIp;
  const res = await issueOtp(phone);
  if (!res.ok) return res;
  const staff = await isStaffPhone(phone);
  const cap = await countDailySend(staff);
  if (!cap.ok) return cap;
  try {
    await sms.sendOtp(phone, res.code);
  } catch (e) {
    await alert("sms_failed", "A login code couldn't be sent by SMS: customers may not be able to log in.", { provider: sms.name, error: e instanceof Error ? e.message : String(e) });
    return { ok: false, error: "We couldn't send the SMS right now. Please try again in a minute." };
  }
  // Never put an admin's code on screen in production, even if dev mode is left on by mistake.
  const showCode = otpDevMode() && !(process.env.NODE_ENV === "production" && staff);
  return { ok: true, phone, masked: maskPhone(phone), devCode: showCode ? res.code : undefined };
}

export type OtpVerifyResult = { ok: true; isNew: boolean } | { ok: false; error: string };

export async function verifyOtpAction(phone: string, code: string): Promise<OtpVerifyResult> {
  if (typeof phone !== "string" || typeof code !== "string" || phone.length > 20) return { ok: false, error: "Enter the 6-digit OTP." };
  const normalized = normalizePhone(phone);
  if (!normalized || !/^\d{6}$/.test(code)) return { ok: false, error: "Enter the 6-digit OTP." };
  const limit = await checkVerifyLimit(clientIp(await headers()));
  if (!limit.ok) return limit;
  const res = await verifyOtp(normalized, code, { allowAdminPin: otpDevMode() && (await isStaffPhone(normalized)) });
  if (!res.ok) return res;

  const becomeOwner = await ownerBootstrap(normalized);
  let user = await db.user.findUnique({ where: { phone: normalized } });
  const isNew = !user;
  // Logging in follows the notice beside "Get OTP" (privacy notice + terms): record which version they saw (D-081).
  const accepted = { policyVersion: POLICY_VERSION, policyAcceptedAt: new Date() };
  if (!user) {
    user = await db.user.create({ data: { phone: normalized, role: becomeOwner ? "OWNER" : "CUSTOMER", ...accepted } });
  } else if (user.policyVersion !== POLICY_VERSION) {
    user = await db.user.update({ where: { id: user.id }, data: accepted });
  }
  if (becomeOwner && user.role !== "OWNER") {
    user = await db.user.update({ where: { id: user.id }, data: { role: "OWNER" } });
    // Role changed: sessions signed in before it end (D-059).
    await revokeSessions(user.id);
  }
  if (becomeOwner) await audit({ action: "admin.owner_setup", entity: "admin", entityId: user.id, summary: `${normalized} became the store's first owner (listed in ADMIN_PHONES, no owner yet)`, after: { role: "OWNER" } });
  await startSession(user);
  await mergeGuestCart(user.id);
  return { ok: true, isNew: isNew || !user.name };
}

export async function saveName(name: string) {
  const user = await requireUser();
  if (typeof name !== "string") return { ok: false };
  const clean = name.trim().slice(0, 60);
  if (clean) await db.user.update({ where: { id: user.id }, data: { name: clean } });
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
  return { ok: true };
}

export async function logout() {
  await endSession();
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
  redirect("/");
}

/** Sign out on every device, this one included (D-059). */
export async function logoutEverywhere() {
  const session = await getSession();
  if (session) await revokeSessions(session.uid);
  await endSession();
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
  redirect("/login");
}
