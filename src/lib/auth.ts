import "server-only";
import { cache } from "react";
import { createHash, randomBytes } from "crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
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

export async function requireAdmin() {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") redirect("/");
  return user;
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
      ip: (h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null)?.slice(0, 64),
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
  store.delete(SESSION_COOKIE);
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

/** Delete sessions that ended more than a week ago (daily cron). */
export async function pruneSessions() {
  const cutoff = new Date(Date.now() - 7 * DAY);
  const res = await db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
  return res.count;
}
