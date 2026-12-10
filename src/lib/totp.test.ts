import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotpSecret, hotp, matchTotp, otpauthUri, stepAt, totpCode } from "./totp";

// RFC 6238 appendix B (SHA1): secret "12345678901234567890", 8 digits.
const RFC_KEY = Buffer.from("12345678901234567890");
const RFC_VECTORS: [number, string][] = [
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"],
];

describe("totp", () => {
  it("matches the RFC 6238 test vectors", () => {
    for (const [t, code] of RFC_VECTORS) expect(hotp(RFC_KEY, Math.floor(t / 30), 8)).toBe(code);
  });

  it("matches RFC 4226 HOTP vectors (6 digits)", () => {
    expect(hotp(RFC_KEY, 0)).toBe("755224");
    expect(hotp(RFC_KEY, 9)).toBe("520489");
  });

  it("round-trips base32", () => {
    const buf = Buffer.from("12345678901234567890");
    expect(base32Encode(buf)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode("gezd gnbv-gy3tqojqgezdgnbvgy3tqojq")).toEqual(buf);
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(s))).toBe(s);
  });

  it("accepts the current code and one step either side, nothing further", () => {
    const secret = generateTotpSecret();
    const t = 1_800_000_000_000;
    const now = stepAt(t);
    expect(matchTotp(secret, totpCode(secret, t), { time: t })).toBe(now);
    expect(matchTotp(secret, totpCode(secret, t - 30_000), { time: t })).toBe(now - 1);
    expect(matchTotp(secret, totpCode(secret, t + 30_000), { time: t })).toBe(now + 1);
    const old = totpCode(secret, t - 90_000);
    // Could collide by chance with a valid neighbour; only assert when it doesn't.
    if (![-1, 0, 1].some((d) => totpCode(secret, t + d * 30_000) === old)) expect(matchTotp(secret, old, { time: t })).toBeNull();
  });

  it("refuses a code that was already used (replay)", () => {
    const secret = generateTotpSecret();
    const t = 1_800_000_000_000;
    const code = totpCode(secret, t);
    const step = matchTotp(secret, code, { time: t });
    expect(matchTotp(secret, code, { time: t, lastStep: step })).toBeNull();
  });

  it("refuses malformed codes", () => {
    const secret = generateTotpSecret();
    expect(matchTotp(secret, "12345")).toBeNull();
    expect(matchTotp(secret, "abcdef")).toBeNull();
    expect(matchTotp(secret, "")).toBeNull();
  });

  it("builds an otpauth URI", () => {
    expect(otpauthUri("ABC", "+919999999999")).toBe(
      "otpauth://totp/The%20Bag%20Studio%3A%2B919999999999?secret=ABC&issuer=The%20Bag%20Studio&algorithm=SHA1&digits=6&period=30",
    );
  });
});
