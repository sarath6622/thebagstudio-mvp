import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

/**
 * The anonymous visitor id (D-084, D-085): a random value in the httpOnly `tbs_vid` cookie. It counts people
 * in the search log and ties a guest's recent searches and recently viewed products to their device. It is
 * only set by the search log and product-view endpoints, i.e. once someone searches or opens a product.
 */
export const VISITOR_COOKIE = "tbs_vid";
const VALID = /^[A-Za-z0-9_-]{16,40}$/;

/** The visitor id from the cookie, or null (server components can read it; only routes and actions can set it). */
export async function readVisitorId(): Promise<string | null> {
  const v = (await cookies()).get(VISITOR_COOKIE)?.value;
  return v && VALID.test(v) ? v : null;
}

/** The visitor id, creating the cookie when there's none. Route handlers and server actions only. */
export async function ensureVisitorId(): Promise<string> {
  const existing = await readVisitorId();
  if (existing) return existing;
  const id = randomBytes(16).toString("base64url");
  (await cookies()).set(VISITOR_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return id;
}
