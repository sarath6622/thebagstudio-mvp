import "server-only";
import { policy } from "@/data/business";
import { cache } from "react";
import { createHash, randomBytes } from "crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { isAdminRole } from "./roles";
import { clientIp } from "./client-ip";
import { LEGACY_SESSION_COOKIE, SESSION_COOKIE, SESSION_IDLE_DAYS, SESSION_MAX_DAYS } from "./session";

/**
 * Database-backed sessions (D-059, plan P2.1). The cookie holds a random 32-byte token; the Session row holds
 * its SHA-256. Every request looks the row up (once, via React cache): revoked, expired or deleted → signed
 * out. Sessions slide forward while used (30 days idle), capped at 180 days from sign-in. The user's role is
 * always read from the database, never from the cookie.
 */

const DAY = 86_400_000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const loadSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const s = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  const now = Date.now();
  if (!s || s.revokedAt || s.expiresAt.getTime() <= now) return null;
  // Slide the expiry forward, at most once an hour per session.
  if (now - s.lastSeenAt.getTime() > 3_600_000) {
    const expiresAt = new Date(Math.min(now + SESSION_IDLE_DAYS * DAY, s.createdAt.getTime() + SESSION_MAX_DAYS * DAY));
    await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date(now), expiresAt } }).catch(() => {});
  }
  return s;
});

/** The signed-in session: `{ id, uid, role, phone }` (role/phone from the database), or null. */
export async function getSession() {
  const s = await loadSession();
  return s ? { id: s.id, uid: s.userId, role: s.user.role, phone: s.user.phone } : null;
}

/** Current user from DB, or null. */
export async function getUser() {
  return (await loadSession())?.user ?? null;
}

export async function requireUser(next = "/") {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

// ── Admin access (D-060) ─────────────────────────────────────────────────────
// Phone OTP alone gives a customer session. The admin panel also needs the authenticator code, entered in this
// session within the last 12 hours, and an admin request in the last hour. Risky actions (refunds, deletes,
// exports, managing admins) need the code again if it wasn't entered in the last 5 minutes.

export const ADMIN_MAX_MS = 12 * 3_600_000;
export const ADMIN_IDLE_MS = 3_600_000;
export const STEP_UP_MS = 5 * 60_000;

type Loaded = NonNullable<Awaited<ReturnType<typeof loadSession>>>;
export type AdminGate = "ok" | "login" | "forbidden" | "enrol" | "verify";

function adminFresh(s: Loaded, now = Date.now()) {
  if (!s.mfaAt || now - s.mfaAt.getTime() > ADMIN_MAX_MS) return false;
  return now - (s.adminSeenAt ?? s.mfaAt).getTime() <= ADMIN_IDLE_MS;
}

/** Where the signed-in visitor stands with the admin panel. */
export async function adminGate(): Promise<AdminGate> {
  const s = await loadSession();
  if (!s) return "login";
  if (!isAdminRole(s.user.role)) return "forbidden";
  if (!s.user.totpEnabledAt) return "enrol";
  return adminFresh(s) ? "ok" : "verify";
}

/** The admin page being opened (set by the proxy), to come back to after the code. */
async function currentAdminPath() {
  const p = (await headers()).get("x-tbs-path");
  return p && p.startsWith("/admin") ? p : "/admin";
}

export async function requireAdmin() {
  const gate = await adminGate();
  if (gate === "login") redirect(`/login?next=${encodeURIComponent(await currentAdminPath())}`);
  if (gate === "forbidden") redirect("/");
  if (gate !== "ok") redirect(`/login/2fa?next=${encodeURIComponent(await currentAdminPath())}`);
  const s = (await loadSession())!;
  // Idle clock: at most one write a minute.
  if (!s.adminSeenAt || Date.now() - s.adminSeenAt.getTime() > 60_000) {
    await db.session.update({ where: { id: s.id }, data: { adminSeenAt: new Date() } }).catch(() => {});
  }
  return s.user;
}

/** Owner-only pages and actions (managing admins). */
export async function requireOwner() {
  const user = await requireAdmin();
  if (user.role !== "OWNER") redirect("/admin");
  return user;
}

/** The authenticator code was just entered in this session: admin access starts, and counts as a step-up. */
export async function markSecondFactor(opts: { stepUpOnly?: boolean } = {}) {
  const s = await loadSession();
  if (!s) return;
  const now = new Date();
  await db.session.update({ where: { id: s.id }, data: opts.stepUpOnly ? { stepUpAt: now } : { mfaAt: now, adminSeenAt: now, stepUpAt: now } });
}

/** True if the code was entered in this session in the last 5 minutes (required for risky actions). */
export async function hasRecentStepUp() {
  const s = await loadSession();
  return !!s?.stepUpAt && Date.now() - s.stepUpAt.getTime() <= STEP_UP_MS;
}

/** Sign this browser in as `user`: a new Session row and cookie. */
export async function startSession(user: { id: string }) {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_IDLE_DAYS * DAY),
      ip: clientIp(h),
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    },
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_DAYS * 86_400,
  });
  store.delete(LEGACY_SESSION_COOKIE);
}

/** Sign this browser out: revoke its session and clear the cookie. */
export async function endSession() {
  const s = await loadSession();
  if (s) await db.session.updateMany({ where: { id: s.id, revokedAt: null }, data: { revokedAt: new Date() } });
  const store = await cookies();
  // Expire it with the attributes it was set with: a bare delete() sends no Secure flag, and browsers ignore
  // a Set-Cookie for a __Host- cookie without it, so the cookie used to survive logout on production.
  store.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
  store.delete(LEGACY_SESSION_COOKIE);
}

/** Sign a user out everywhere (optionally keeping one session, e.g. the current device). */
export async function revokeSessions(userId: string, opts: { except?: string } = {}) {
  const res = await db.session.updateMany({
    where: { userId, revokedAt: null, ...(opts.except ? { id: { not: opts.except } } : {}) },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/**
 * Delete sessions that ended more than `policy.retention.loginRecordDays` ago (daily cron). Kept that long as
 * the record of who signed in from where (DPDP Rules 2025, rule 8(3): a year of processing logs; D-081).
 */
export async function pruneSessions() {
  const cutoff = new Date(Date.now() - policy.retention.loginRecordDays * DAY);
  const res = await db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
  return res.count;
}
