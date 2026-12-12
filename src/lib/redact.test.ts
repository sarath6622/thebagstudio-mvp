import { describe, expect, it } from "vitest";
import { REDACTED, maskPhoneForLog, redact, scrubText } from "./redact";

describe("maskPhoneForLog", () => {
  it("keeps only the last 4 digits", () => {
    expect(maskPhoneForLog("+919876543210")).toBe("+91******3210");
    expect(maskPhoneForLog("98765 43210")).toBe("+91******3210");
  });
});

describe("scrubText", () => {
  it("masks Indian mobile numbers in every common shape", () => {
    for (const n of ["+919876543210", "+91 98765 43210", "919876543210", "09876543210", "9876543210", "98765-43210"]) {
      expect(scrubText(`call ${n} now`)).toBe("call +91******3210 now");
    }
  });

  it("removes emails", () => {
    expect(scrubText("from a.b+c@mail.example.in ok")).toBe("from [email] ok");
  });

  it("leaves ids, amounts, timestamps and order numbers alone", () => {
    const s = "TBS-10423 pay_Nx9876543210ab ₹1,250.00 1765500000000 2026-12-12T10:00:00Z order_9876543210 cmabc9876543210";
    expect(scrubText(s)).toBe(s);
  });
});

describe("redact", () => {
  it("drops secrets and personal fields, masks phones, keeps the rest", () => {
    const out = redact({
      otp: "123456",
      code: "654321",
      token: "abc",
      authorization: "Bearer x",
      webhookSecret: "s",
      address: { line1: "12 MG Road" },
      email: "a@b.co",
      phone: "+919876543210",
      orderNumber: "TBS-1042",
      amount: 125000,
      errorCode: "BAD_REQUEST_ERROR",
      nested: [{ mobile: "9876543210", note: "ring 9876543210" }],
    });
    expect(out).toEqual({
      otp: REDACTED,
      code: REDACTED,
      token: REDACTED,
      authorization: REDACTED,
      webhookSecret: REDACTED,
      address: REDACTED,
      email: REDACTED,
      phone: "+91******3210",
      orderNumber: "TBS-1042",
      amount: 125000,
      errorCode: "BAD_REQUEST_ERROR",
      nested: [{ mobile: "+91******3210", note: "ring +91******3210" }],
    });
  });

  it("keeps Sentry context names (browser, OS) and survives cycles", () => {
    const a: Record<string, unknown> = { browser: { name: "Safari", version: "18" } };
    a.self = a;
    expect(redact(a)).toEqual({ browser: { name: "Safari", version: "18" }, self: "[circular]" });
  });

  it("turns errors into a scrubbed name + message", () => {
    expect(redact({ e: new Error("no user 9876543210") })).toEqual({ e: { name: "Error", message: "no user +91******3210" } });
  });
});
