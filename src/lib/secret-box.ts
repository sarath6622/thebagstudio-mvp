import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

/**
 * AES-256-GCM for small secrets stored in the database (authenticator secrets, D-060). The key is derived from
 * AUTH_SECRET, so a copy of the database alone can't read them. Not marked server-only so the local
 * `npm run admin:code` script can use it; never import it from client code.
 */
function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return Buffer.from(hkdfSync("sha256", secret, "tbs-admin-2fa", "totp-secret", 32));
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSecret(stored: string): string | null {
  try {
    const [v, iv, tag, data] = stored.split(".");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null; // AUTH_SECRET changed, or the value was tampered with
  }
}

