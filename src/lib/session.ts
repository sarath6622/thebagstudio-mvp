// Session constants shared by the proxy (src/proxy.ts) and the server. The session itself lives in the database (D-059,
// src/lib/auth.ts); the proxy only checks that the cookie exists, as a cheap redirect.

/** `__Host-` (production): only sent to this exact host over HTTPS, path /, can't be set by a subdomain. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-tbs_sid" : "tbs_sid";
/** The JWT cookie used before v0.9.0; cleared on login/logout. */
export const LEGACY_SESSION_COOKIE = "tbs_session";

export const SESSION_IDLE_DAYS = 30;
export const SESSION_MAX_DAYS = 180;
