import "server-only";
import { log } from "./log";

/**
 * Cloudflare Turnstile, the CAPTCHA on the login form (D-062). On when TURNSTILE_SITE_KEY and
 * TURNSTILE_SECRET_KEY are set; otherwise off (local development). Cloudflare's test keys
 * (site 1x00000000000000000000AA, secret 1x0000000000000000000000000000000AA) always pass.
 */

export const turnstileSiteKey = () => (process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY || null : null);

export type TurnstileResult = { ok: true } | { ok: false; error: string };

export async function verifyTurnstile(token: string | undefined, ip: string | null): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !process.env.TURNSTILE_SITE_KEY) return { ok: true };
  if (!token) return { ok: false, error: "Please complete the security check, then try again." };
  try {
    const body = new URLSearchParams({ secret, response: token.slice(0, 2048), ...(ip ? { remoteip: ip } : {}) });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(5000) });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (data.success) return { ok: true };
    log.warn("turnstile", "refused", { errorCodes: data["error-codes"] ?? [] });
    return { ok: false, error: "We couldn't verify you're not a bot. Please try again." };
  } catch (e) {
    // Cloudflare unreachable: let the request through rather than lock everyone out. The IP and daily limits still apply.
    log.error("turnstile", "verification unavailable, allowing", {}, e);
    return { ok: true };
  }
}
