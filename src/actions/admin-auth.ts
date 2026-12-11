"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { adminGate, getUser, hasRecentStepUp, markSecondFactor, requireAdmin, requireOwner, revokeSessions } from "@/lib/auth";
import { checkSecondFactor, replaceBackupCodes, resetSecondFactor } from "@/lib/admin-2fa";
import { audit } from "@/lib/audit";
import { ROLE_LABEL } from "@/lib/roles";
import { parseArgs, zId } from "@/lib/validate";

const who = (u: { name: string | null; phone: string }) => (u.name ? `${u.name} (${u.phone})` : u.phone);
const logFailure = (where: string, error: string) => audit({ action: "auth.code_failed", entity: "auth", summary: `Wrong authenticator code (${where}): ${error}` });

/**
 * Admin two-step login and admin management (D-060).
 * Risky actions elsewhere return `{ needsCode: true }` when the code wasn't entered in the last 5 minutes;
 * the admin's browser then asks for it (StepUpDialog → confirmStepUp) and runs the action again.
 */

export type CodeState = { error?: string; backupCodes?: string[]; backupLeft?: number; done?: string };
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
  if (!res.ok) {
    await logFailure("setting up", res.error);
    return { error: res.error };
  }
  const backupCodes = await replaceBackupCodes(user.id);
  await audit({ action: "auth.2fa_setup", entity: "auth", entityId: user.id, summary: "Set up two-step login (authenticator app) and got 10 backup codes" });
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
  if (!res.ok) {
    await logFailure("admin sign-in", res.error);
    return { error: res.error };
  }
  await markSecondFactor();
  await audit({ action: "auth.admin_signin", entity: "auth", entityId: user.id, summary: res.usedBackup ? `Signed in to the admin with a backup code (${res.backupLeft} left)` : "Signed in to the admin" });
  if (res.usedBackup) return { backupLeft: res.backupLeft }; // the page says how many are left, then continues
  // Not redirect(): that navigates inside the browser, which can reuse a cached "go to /login/2fa" answer for
  // /admin and loop. The page does a full load of `done` instead (TwoStep.tsx goToAdmin).
  return { done: safeNext(form.get("next")) };
}

/** Re-enter the code before a risky action. */
export async function confirmStepUp(code: string): Promise<StepUpResult> {
  const user = await requireAdmin();
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { error: "Enter the 6-digit code from the app." };
  const res = await checkSecondFactor(user.id, parsed.data);
  if (!res.ok) {
    await logFailure("confirming an action", res.error);
    return { error: res.error };
  }
  await markSecondFactor({ stepUpOnly: true });
  if (res.usedBackup) await audit({ action: "auth.backup_used", entity: "auth", entityId: user.id, summary: `Confirmed an action with a backup code (${res.backupLeft} left)` });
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
  const codes = await replaceBackupCodes(user.id);
  await audit({ action: "auth.backup_codes", entity: "auth", entityId: user.id, summary: "Made new backup codes (the old ones stopped working)" });
  return { ok: true, codes };
}

// ── Managing admins (owner only) ─────────────────────────────────────────────

const roleSchema = z.enum(["ADMIN", "OWNER"]);

export async function addAdmin(rawPhone: string, rawName: string, role: string): Promise<StepUpResult> {
  await requireOwner();
  parseArgs(z.object({ rawPhone: z.string().max(20), rawName: z.string().max(100), role: z.string().max(20) }), { rawPhone, rawName, role });
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  const phone = normalizePhone(rawPhone);
  if (!phone) return { error: "Enter a valid 10-digit mobile number." };
  const r = roleSchema.safeParse(role);
  if (!r.success) return { error: "Choose Admin or Owner." };
  const name = rawName.trim().slice(0, 60) || null;
  const existing = await db.user.findUnique({ where: { phone } });
  if (existing && existing.role !== "CUSTOMER") return { error: "That number is already an admin." };
  let targetId: string;
  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { role: r.data, ...(name && !existing.name ? { name } : {}) } });
    await revokeSessions(existing.id); // role changed (D-059): they sign in again, then set up two-step login
    targetId = existing.id;
  } else {
    targetId = (await db.user.create({ data: { phone, name, role: r.data } })).id;
  }
  await audit({
    action: "admin.add", entity: "admin", entityId: targetId,
    summary: `Made ${who({ name: name ?? existing?.name ?? null, phone })} ${ROLE_LABEL[r.data].toLowerCase()}${existing ? " (existing customer)" : ""}`,
    before: { role: existing?.role ?? null }, after: { role: r.data },
  });
  revalidatePath("/admin/team");
  return { ok: true, message: "Added. They log in with their phone and set up an authenticator app on their first visit to the admin." };
}

export async function changeAdminRole(userId: string, role: string): Promise<StepUpResult> {
  const me = await requireOwner();
  parseArgs(zId, userId, "user id");
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  if (userId === me.id) return { error: "You can't change your own role. Ask another owner." };
  const r = z.enum(["CUSTOMER", "ADMIN", "OWNER"]).safeParse(role);
  if (!r.success) return { error: "Unknown role." };
  const u = await db.user.findUnique({ where: { id: userId }, select: { role: true, name: true, phone: true } });
  if (!u || u.role === "CUSTOMER") return { error: "Not an admin." };
  if (u.role === r.data) return { ok: true };
  await db.user.update({ where: { id: userId }, data: { role: r.data } });
  await revokeSessions(userId);
  if (r.data === "CUSTOMER") await resetSecondFactor(userId);
  await audit({
    action: r.data === "CUSTOMER" ? "admin.remove" : "admin.role", entity: "admin", entityId: userId,
    summary: r.data === "CUSTOMER" ? `Removed ${who(u)}'s admin access` : `Changed ${who(u)} from ${ROLE_LABEL[u.role]} to ${ROLE_LABEL[r.data]}`,
    before: { role: u.role }, after: { role: r.data },
  });
  revalidatePath("/admin/team");
  return { ok: true, message: r.data === "CUSTOMER" ? "Removed. Their admin access ended straight away." : "Role changed. They sign in again." };
}

export async function resetAdminAuthenticator(userId: string): Promise<StepUpResult> {
  const me = await requireOwner();
  parseArgs(zId, userId, "user id");
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  if (userId === me.id) return { error: "Use your backup codes, or ask another owner to reset yours." };
  const u = await db.user.findUnique({ where: { id: userId }, select: { name: true, phone: true, role: true } });
  if (!u || u.role === "CUSTOMER") return { error: "Not an admin." };
  await resetSecondFactor(userId);
  await revokeSessions(userId);
  await audit({ action: "admin.reset_2fa", entity: "admin", entityId: userId, summary: `Reset ${who(u)}'s authenticator (they set it up again and were signed out)` });
  revalidatePath("/admin/team");
  return { ok: true, message: "Reset. They set up their authenticator again on their next admin visit." };
}
