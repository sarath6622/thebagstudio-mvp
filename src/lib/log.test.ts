import { afterEach, describe, expect, it, vi } from "vitest";
const sentry = vi.hoisted(() => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);
const { log, requestIdFrom } = await import("./log");

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.LOG_FORMAT;
});

describe("log", () => {
  it("writes one JSON line with personal data removed", () => {
    process.env.LOG_FORMAT = "json";
    const out = vi.spyOn(console, "warn").mockImplementation(() => {});
    log.warn("otp", "code sent to 9876543210", { phone: "+919876543210", code: "123456", orderNumber: "TBS-7" });
    const line = JSON.parse(out.mock.calls[0][0] as string);
    expect(line).toMatchObject({ level: "warn", scope: "otp", msg: "code sent to +91******3210", phone: "+91******3210", code: "[redacted]", orderNumber: "TBS-7" });
    expect(out.mock.calls[0][0]).not.toContain("123456");
  });

  it("reports errors to Sentry grouped by scope + message, or by alert kind", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const msg = sentry.captureMessage;
    const exc = sentry.captureException;

    log.error("payments", "webhook failed", { requestId: "bom1::x", otp: "1" });
    expect(msg.mock.calls[0][1]).toMatchObject({ fingerprint: ["payments", "webhook failed"], tags: { scope: "payments", request_id: "bom1::x" }, extra: { otp: "[redacted]" } });

    const err = new Error("boom");
    log.error("alert", "money", { alert: "payment_mismatch" }, err);
    expect(exc).toHaveBeenCalledWith(err, expect.objectContaining({ fingerprint: ["alert", "payment_mismatch"], tags: { scope: "alert", alert: "payment_mismatch" } }));
  });

  it("reads the request id", () => {
    expect(requestIdFrom(new Headers({ "x-vercel-id": "bom1::abc" }))).toBe("bom1::abc");
    expect(requestIdFrom(new Headers())).toBeUndefined();
  });
});
