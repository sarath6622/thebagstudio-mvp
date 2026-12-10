import "server-only";
import { createHmac, randomBytes } from "crypto";
import { decryptSecret, encryptSecret } from "./secret-box";
import { db } from "./db";
import { generateTotpSecret, matchTotp } from "./totp";

/**
 * Admin two-step login (D-060, plan P2.2). Admins add the shop to an authenticator app once (enrolment), then
 * enter its 6-digit code after the phone OTP. Ten one-time backup codes cover a lost phone; the owner can
 * also reset someone's authenticator from the Admins page.
 * - The secret is stored AES-256-GCM encrypted (key derived from AUTH_SECRET), so a database copy alone
 *   can't produce codes. Rotating AUTH_SECRET means admins enrol again.
 * - A used code (its 30-second step) is refused afterwards: no replay.
 * - 5 wrong codes in a row lock the code check for 15 minutes.
 */

const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
export const BACKUP_CODE_COUNT = 10;

const hashBackup = (code: string) =>
  createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`backup:${normalizeBackup(code)}`).digest("hex");
const normalizeBackup = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Backup codes look like "k7m2-x9qp" (no 0/o/1/l, to read back easily). */
const looksLikeBackup = (code: string) => normalizeBackup(code).length === 8 && /[a-z]/.test(normalizeBackup(code));

function newBackupCode() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(8);
  const s = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** The secret to show while enrolling: reuses an unfinished one so a page refresh shows the same QR code. */
export async function enrolmentSecret(userId: string): Promise<string> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true } });
  if (u.totpEnabledAt) throw new Error("Already set up");
  const existing = u.totpSecret ? decryptSecret(u.totpSecret) : null;
  if (existing) return existing;
  const secret = generateTotpSecret();
  await db.user.update({ where: { id: userId }, data: { totpSecret: encryptSecret(secret), totpLastStep: null, totpFailures: 0 } });
  return secret;
}

/** Fresh backup codes (the old ones stop working). Returned once, stored only as hashes. */
export async function replaceBackupCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, newBackupCode);
  await db.$transaction([
    db.backupCode.deleteMany({ where: { userId } }),
    db.backupCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashBackup(c) })) }),
  ]);
  return codes;
}

type CheckResult = { ok: true; usedBackup: boolean; backupLeft?: number } | { ok: false; error: string };

/** Lockout bookkeeping for a wrong code. */
async function fail(userId: string, failures: number): Promise<CheckResult> {
  const n = failures + 1;
  if (n >= MAX_FAILURES) {
    await db.user.update({ where: { id: userId }, data: { totpFailures: 0, totpLockedUntil: new Date(Date.now() + LOCK_MS) } });
    return { ok: false, error: "Too many wrong codes. Try again in 15 minutes." };
  }
  await db.user.update({ where: { id: userId }, data: { totpFailures: n } });
  return { ok: false, error: `That code didn't work. ${MAX_FAILURES - n} ${MAX_FAILURES - n === 1 ? "try" : "tries"} left.` };
}

/**
 * Check an authenticator code (or a backup code). While enrolling (`enrolling: true`) only the pending
 * secret's codes count, and success switches two-step login on.
 */
export async function checkSecondFactor(userId: string, code: string, opts: { enrolling?: boolean } = {}): Promise<CheckResult> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { totpSecret: true, totpEnabledAt: true, totpLastStep: true, totpFailures: true, totpLockedUntil: true },
  });
  if (!u?.totpSecret) return { ok: false, error: "Two-step login isn't set up." };
  if (!!u.totpEnabledAt === !!opts.enrolling) return { ok: false, error: opts.enrolling ? "Already set up." : "Finish setting up first." };
  if (u.totpLockedUntil && u.totpLockedUntil.getTime() > Date.now()) {
    const mins = Math.ceil((u.totpLockedUntil.getTime() - Date.now()) / 60_000);
    return { ok: false, error: `Too many wrong codes. Try again in ${mins} ${mins === 1 ? "minute" : "minutes"}.` };
  }

  if (!opts.enrolling && looksLikeBackup(code)) {
    const used = await db.backupCode.updateMany({ where: { userId, codeHash: hashBackup(code), usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) return fail(userId, u.totpFailures);
    await db.user.update({ where: { id: userId }, data: { totpFailures: 0, totpLockedUntil: null } });
    const backupLeft = await db.backupCode.count({ where: { userId, usedAt: null } });
    return { ok: true, usedBackup: true, backupLeft };
  }

  const secret = decryptSecret(u.totpSecret);
  if (!secret) return { ok: false, error: "Your authenticator needs setting up again. Ask the owner to reset it." };
  const step = matchTotp(secret, code, { lastStep: u.totpLastStep });
  if (step == null) {
    // A real code that was already used (e.g. just now for another step): say so, and don't count it.
    if (matchTotp(secret, code) != null) return { ok: false, error: "That code was already used. Wait for the next one in your app." };
    return fail(userId, u.totpFailures);
  }
  // Guarded write: two requests with the same code can't both pass.
  const res = await db.user.updateMany({
    where: { id: userId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
    data: {
      totpLastStep: step,
      totpFailures: 0,
      totpLockedUntil: null,
      ...(opts.enrolling ? { totpEnabledAt: new Date() } : {}),
    },
  });
  if (!res.count) return { ok: false, error: "That code was already used. Wait for the next one." };
  return { ok: true, usedBackup: false };
}

/** Owner resets someone's authenticator (lost phone): they enrol again at their next admin visit. */
export async function resetSecondFactor(userId: string) {
  await db.$transaction([
    db.backupCode.deleteMany({ where: { userId } }),
    db.user.update({
      where: { id: userId },
      data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpFailures: 0, totpLockedUntil: null },
    }),
  ]);
}
