import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrubEvent } from "./sentry-scrub";

describe("scrubEvent", () => {
  it("removes personal data from a Sentry event", () => {
    const event = {
      type: undefined,
      message: "login failed for 9876543210",
      exception: { values: [{ type: "Error", value: "no account for a@b.co" }] },
      user: { id: "u1", phone: "+919876543210", ip_address: "1.2.3.4" },
      request: {
        url: "https://shop.example/login?phone=9876543210",
        cookies: { tbs_session: "secret" },
        data: { otp: "123456" },
        headers: { "user-agent": "UA", cookie: "tbs_session=secret", authorization: "Bearer x", "x-vercel-id": "bom1::abc" },
      },
      extra: { otp: "123456", orderNumber: "TBS-1" },
      breadcrumbs: [{ message: "sent to +91 98765 43210", data: { token: "t" } }],
    } as unknown as ErrorEvent;

    const out = scrubEvent(event);
    expect(out.message).toBe("login failed for +91******3210");
    expect(out.exception?.values?.[0].value).toBe("no account for [email]");
    expect(out.user).toEqual({ id: "u1" });
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.data).toBeUndefined();
    expect(out.request?.url).toBe("https://shop.example/login?phone=+91******3210");
    expect(out.request?.headers).toEqual({ "user-agent": "UA", "x-vercel-id": "bom1::abc" });
    expect(out.extra).toEqual({ otp: "[redacted]", orderNumber: "TBS-1" });
    expect(out.breadcrumbs?.[0]).toMatchObject({ message: "sent to +91******3210", data: { token: "[redacted]" } });
  });
});
