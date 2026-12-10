import { createHmac, randomBytes } from "crypto";

/**
 * Time-based one-time codes (RFC 6238, as used by Google Authenticator, Microsoft Authenticator, 1Password…):
 * HMAC-SHA1, 6 digits, 30-second steps. Small enough to own outright; unit-tested against the RFC's vectors.
 * Pure functions only: storage, encryption and lockouts live in admin-2fa.ts (D-060).
 */

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** Steps either side of now that still count (clock drift, a code typed as it rolled over). */
const DRIFT_STEPS = 1;

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Invalid base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new 160-bit secret, base32 (what authenticator apps take). */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function stepAt(time: number): number {
  return Math.floor(time / 1000 / TOTP_STEP_SECONDS);
}

/** The code for one step (HOTP, RFC 4226). `key` is the raw secret bytes. */
export function hotp(key: Buffer, counter: number, digits = TOTP_DIGITS): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", key).update(msg).digest();
  const offset = mac[mac.length - 1] & 0xf;
  const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export function totpCode(secret: string, time = Date.now()): string {
  return hotp(base32Decode(secret), stepAt(time));
}

/**
 * The step a code matches (now ±1 step), or null. Steps at or before `lastStep` are refused, so a code that
 * was already used (or an older one) can't be replayed.
 */
export function matchTotp(secret: string, code: string, opts: { time?: number; lastStep?: number | null } = {}): number | null {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return null;
  const key = base32Decode(secret);
  const now = stepAt(opts.time ?? Date.now());
  for (let s = now - DRIFT_STEPS; s <= now + DRIFT_STEPS; s++) {
    if (opts.lastStep != null && s <= opts.lastStep) continue;
    if (hotp(key, s) === digits) return s;
  }
  return null;
}

/** What the QR code holds: opens the authenticator app's "add account". */
export function otpauthUri(secret: string, account: string, issuer = "The Bag Studio"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
}

/** "ABCD EFGH …": the secret grouped for typing by hand. */
export function groupSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}
