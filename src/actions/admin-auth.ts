"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { adminGate, getUser, hasRecentStepUp, markSecondFactor, requireAdmin, requireOwner, revokeSessions } from "@/lib/auth";
import { checkSecondFactor, replaceBackupCodes, resetSecondFactor } from "@/lib/admin-2fa";

/**
 * Admin two-step login and admin management (D-060).
 * Risky actions elsewhere return `{ needsCode: true }` when the code wasn't entered in the last 5 minutes;
 * the admin's browser then asks for it (StepUpDialog → confirmStepUp) and runs the action again.
 */

export type CodeState = { error?: string; backupCodes?: string[]; backupLeft?: number };
export type StepUpResult = { ok?: boolean; error?: string; needsCode?: boolean; message?: string };

const codeSchema = z.string().trim().min(6).max(20);
const safeNext = (next: unknown) => (typeof next === "string" && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin");

/** First admin visit: the code from the newly added authenticator. Turns two-step login on, returns backup codes. */
export async function finishEnrolment(_: CodeState, form: FormData): Promise<CodeState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  if ((await adminGate()) !== "enrol") return { error: "Two-step login is already set up. Reload the page." };
  const code = codeSchema.safeParse(form.get("code"));
  if (!code.success) return { error: "Enter the 6-digit code from the app." };
  const res = await checkSecondFactor(user.id, code.data, { enrolling: true });
  if (!res.ok) return { error: res.error };
  const backupCodes = await replaceBackupCodes(user.id);
  // Admin access is per session, so this admin's other devices still need the code themselves.
  await markSecondFactor();
  return { backupCodes };
}

/** Admin sign-in step 2: the authenticator (or a backup) code. */
export async function verifyAdminCode(_: CodeState, form: FormData): Promise<CodeState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  const gate = await adminGate();
  if (gate === "forbidden") redirect("/");
  if (gate === "enrol") return { error: "Set up your authenticator first. Reload the page." };
  const code = codeSchema.safeParse(form.get("code"));
  if (!code.success) return { error: "Enter the 6-digit code from the app." };
  const res = await checkSecondFactor(user.id, code.data);
  if (!res.ok) return { error: res.error };
  await markSecondFactor();
  if (res.usedBackup) return { backupLeft: res.backupLeft }; // the page says how many are left, then continues
  redirect(safeNext(form.get("next")));
}

/** Re-enter the code before a risky action. */
export async function confirmStepUp(code: string): Promise<StepUpResult> {
  const user = await requireAdmin();
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { error: "Enter the 6-digit code from the app." };
  const res = await checkSecondFactor(user.id, parsed.data);
  if (!res.ok) return { error: res.error };
  await markSecondFactor({ stepUpOnly: true });
  return { ok: true, message: res.usedBackup ? `Backup code used. ${res.backupLeft} left.` : undefined };
}

/** For links (CSV exports): makes sure the code is fresh before the browser downloads. */
export async function ensureStepUp(): Promise<StepUpResult> {
  await requireAdmin();
  return (await hasRecentStepUp()) ? { ok: true } : { needsCode: true };
}

const NEEDS_CODE = { needsCode: true, error: "Enter your authenticator code to continue." } as const;

/** New backup codes for yourself (the old ones stop working). */
export async function newBackupCodes(): Promise<StepUpResult & { codes?: string[] }> {
  const user = await requireAdmin();
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  return { ok: true, codes: await replaceBackupCodes(user.id) };
}

// ── Managing admins (owner only) ─────────────────────────────────────────────

const roleSchema = z.enum(["ADMIN", "OWNER"]);

export async function addAdmin(rawPhone: string, rawName: string, role: string): Promise<StepUpResult> {
  await requireOwner();
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  const phone = normalizePhone(rawPhone);
  if (!phone) return { error: "Enter a valid 10-digit mobile number." };
  const r = roleSchema.safeParse(role);
  if (!r.success) return { error: "Choose Admin or Owner." };
  const name = rawName.trim().slice(0, 60) || null;
  const existing = await db.user.findUnique({ where: { phone } });
  if (existing && existing.role !== "CUSTOMER") return { error: "That number is already an admin." };
  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { role: r.data, ...(name && !existing.name ? { name } : {}) } });
    await revokeSessions(existing.id); // role changed (D-059): they sign in again, then set up two-step login
  } else {
    await db.user.create({ data: { phone, name, role: r.data } });
  }
  revalidatePath("/admin/team");
  return { ok: true, message: "Added. They log in with their phone and set up an authenticator app on their first visit to the admin." };
}

export async function changeAdminRole(userId: string, role: string): Promise<StepUpResult> {
  const me = await requireOwner();
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  if (userId === me.id) return { error: "You can't change your own role. Ask another owner." };
  const r = z.enum(["CUSTOMER", "ADMIN", "OWNER"]).safeParse(role);
  if (!r.success) return { error: "Unknown role." };
  const u = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!u || u.role === "CUSTOMER") return { error: "Not an admin." };
  if (u.role === r.data) return { ok: true };
  await db.user.update({ where: { id: userId }, data: { role: r.data } });
  await revokeSessions(userId);
  if (r.data === "CUSTOMER") await resetSecondFactor(userId);
  revalidatePath("/admin/team");
  return { ok: true, message: r.data === "CUSTOMER" ? "Removed. Their admin access ended straight away." : "Role changed. They sign in again." };
}

export async function resetAdminAuthenticator(userId: string): Promise<StepUpResult> {
  const me = await requireOwner();
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  if (userId === me.id) return { error: "Use your backup codes, or ask another owner to reset yours." };
  await resetSecondFactor(userId);
  await revokeSessions(userId);
  revalidatePath("/admin/team");
  return { ok: true, message: "Reset. They set up their authenticator again on their next admin visit." };
}
