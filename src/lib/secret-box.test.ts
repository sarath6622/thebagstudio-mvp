import { afterEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./secret-box";

describe("secret-box", () => {
  const saved = process.env.AUTH_SECRET;
  afterEach(() => {
    process.env.AUTH_SECRET = saved;
  });

  it("round-trips, with a fresh IV each time", () => {
    process.env.AUTH_SECRET = "test-secret-one";
    const a = encryptSecret("JBSWY3DPEHPK3PXP");
    const b = encryptSecret("JBSWY3DPEHPK3PXP");
    expect(a).not.toBe(b);
    expect(a).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptSecret(a)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("returns null for a tampered value or a different AUTH_SECRET", () => {
    process.env.AUTH_SECRET = "test-secret-one";
    const a = encryptSecret("JBSWY3DPEHPK3PXP");
    const parts = a.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
    expect(decryptSecret(parts.join("."))).toBeNull();
    process.env.AUTH_SECRET = "test-secret-two";
    expect(decryptSecret(a)).toBeNull();
    expect(decryptSecret("garbage")).toBeNull();
  });
});
