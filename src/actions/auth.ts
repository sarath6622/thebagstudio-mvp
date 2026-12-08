"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { normalizePhone, isAdminPhone, maskPhone } from "@/lib/phone";
import { issueOtp, verifyOtp } from "@/lib/otp";
import { sms, otpDevMode } from "@/lib/sms";
import { endSession, requireUser, startSession } from "@/lib/auth";
import { mergeGuestCart } from "@/lib/cart";

export type OtpRequestResult =
  | { ok: true; phone: string; masked: string; devCode?: string }
  | { ok: false; error: string };

export async function requestOtp(rawPhone: string): Promise<OtpRequestResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: "Enter a valid 10-digit mobile number." };
  const res = await issueOtp(phone);
  if (!res.ok) return res;
  await sms.sendOtp(phone, res.code);
  return { ok: true, phone, masked: maskPhone(phone), devCode: otpDevMode() ? res.code : undefined };
}

export type OtpVerifyResult = { ok: true; isNew: boolean } | { ok: false; error: string };

export async function verifyOtpAction(phone: string, code: string): Promise<OtpVerifyResult> {
  const normalized = normalizePhone(phone);
  if (!normalized || !/^\d{6}$/.test(code)) return { ok: false, error: "Enter the 6-digit OTP." };
  const res = await verifyOtp(normalized, code);
  if (!res.ok) return res;

  const admin = isAdminPhone(normalized);
  let user = await db.user.findUnique({ where: { phone: normalized } });
  const isNew = !user;
  if (!user) {
    user = await db.user.create({ data: { phone: normalized, role: admin ? "ADMIN" : "CUSTOMER" } });
  } else if (admin && user.role !== "ADMIN") {
    user = await db.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
  }
  await startSession(user);
  await mergeGuestCart(user.id);
  return { ok: true, isNew: isNew || !user.name };
}

export async function saveName(name: string) {
  const user = await requireUser();
  const clean = name.trim().slice(0, 60);
  if (clean) await db.user.update({ where: { id: user.id }, data: { name: clean } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function logout() {
  await endSession();
  revalidatePath("/", "layout");
  redirect("/");
}
