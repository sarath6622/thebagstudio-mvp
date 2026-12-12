import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hits = new Map<string, number>();
vi.mock("./rate-limit", () => ({
  hitKey: vi.fn(async (key: string, limit: number) => {
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);
    return { ok: count <= limit, count, limit, retryAfterSec: 60 };
  }),
}));

const { alert, chatBody, chatText } = await import("./alerts");

beforeEach(() => {
  hits.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete process.env.ALERT_WEBHOOK_URL;
});

describe("chat messages", () => {
  it("say what happened, where, and the ids, without personal data", () => {
    const text = chatText("payment_mismatch", "Paid ₹1,250.00 by 9876543210", { orderNumber: "TBS-1042", paymentId: "pay_X", phone: "+919876543210" }, "qa");
    expect(text).toBe("⚠️ Payment doesn't match an order (qa)\nPaid ₹1,250.00 by +91******3210\norderNumber: TBS-1042\npaymentId: pay_X");
  });

  it("use the body each service expects", () => {
    expect(chatBody("https://discord.com/api/webhooks/1/x", "hi")).toEqual({ content: "hi" });
    expect(chatBody("https://hooks.slack.com/services/x", "hi")).toEqual({ text: "hi" });
    expect(chatBody("https://api.telegram.org/bot1:x/sendMessage?chat_id=5", "hi")).toEqual({ text: "hi" });
  });
});

describe("alert", () => {
  it("logs and doesn't call out without ALERT_WEBHOOK_URL", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await alert("otp_cap", "paused");
    expect(fetch).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("otp_cap"));
  });

  it("sends one chat message per kind per window", async () => {
    process.env.ALERT_WEBHOOK_URL = "https://hooks.slack.com/services/x";
    const fetch = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetch);
    await alert("refund_failed", "a");
    await alert("refund_failed", "b");
    await alert("otp_cap", "c");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).text).toContain("Refund not sent");
  });

  it("never throws when the chat service fails", async () => {
    process.env.ALERT_WEBHOOK_URL = "https://hooks.slack.com/services/x";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(alert("webhook_failed", "x")).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });
});
