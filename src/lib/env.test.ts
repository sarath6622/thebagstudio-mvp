import { describe, expect, it, vi } from "vitest";
import { assertEnv, checkEnv } from "./env";

// The checks below are about settings; the business details (data/business.ts) count as filled in.
vi.mock("@/data/business", async (orig) => ({ ...(await orig<object>()), missingBusinessDetails: () => [] }));

const LIVE = {
  APP_ENV: "production",
  CSP_ENFORCE: "true",
  DATABASE_URL: "postgres://x",
  AUTH_SECRET: "a".repeat(64),
  PAYMENT_PROVIDER: "razorpay",
  RAZORPAY_KEY_ID: "rzp_live_abc",
  RAZORPAY_KEY_SECRET: "s",
  RAZORPAY_WEBHOOK_SECRET: "w",
  SMS_PROVIDER: "msg91",
  MSG91_API_KEY: "k",
  MSG91_TEMPLATE_ID: "t",
  CRON_SECRET: "c".repeat(32),
  TURNSTILE_SITE_KEY: "s",
  TURNSTILE_SECRET_KEY: "s",
  BLOB_READ_WRITE_TOKEN: "b",
  OTP_DEV_MODE: "false",
  NEXT_PUBLIC_SENTRY_DSN: "https://key@o1.ingest.sentry.io/1",
};

describe("env checks", () => {
  it("lists missing business details (legal name, address, grievance officer…) before launch", () => {
    const { errors, launch } = checkEnv(LIVE, ["legal name", "registered address"]);
    expect(errors).toEqual([]);
    expect(launch).toEqual([expect.stringMatching(/business details.*legal name, registered address/)]);
  });

  it("a report-only CSP is a launch item", () => {
    expect(checkEnv({ ...LIVE, CSP_ENFORCE: "" }).launch.join("\n")).toMatch(/CSP_ENFORCE/);
  });

  it("a real launch setup has no problems", () => {
    expect(checkEnv(LIVE)).toEqual({ errors: [], launch: [] });
  });

  it("flags every demo setting", () => {
    const { errors, launch } = checkEnv({ ...LIVE, OTP_DEV_MODE: "true", ADMIN_DEMO_PIN: "123456", SMS_PROVIDER: "console", PAYMENT_PROVIDER: "dummy" });
    expect(errors).toEqual([]);
    expect(launch.join("\n")).toMatch(/OTP_DEV_MODE/);
    expect(launch.join("\n")).toMatch(/ADMIN_DEMO_PIN/);
    expect(launch.join("\n")).toMatch(/SMS_PROVIDER/);
    expect(launch.join("\n")).toMatch(/dummy/);
  });

  it("flags test-mode Razorpay keys and weak secrets", () => {
    const { launch } = checkEnv({ ...LIVE, RAZORPAY_KEY_ID: "rzp_test_abc", AUTH_SECRET: "short", CRON_SECRET: "" });
    expect(launch.join("\n")).toMatch(/test mode/);
    expect(launch.join("\n")).toMatch(/AUTH_SECRET/);
    expect(launch.join("\n")).toMatch(/CRON_SECRET/);
  });

  it("flags missing error tracking and alerts", () => {
    const none = checkEnv({ ...LIVE, NEXT_PUBLIC_SENTRY_DSN: "" }).launch.join("\n");
    expect(none).toMatch(/NEXT_PUBLIC_SENTRY_DSN/);
    expect(none).toMatch(/Nobody is told/);
    const chatOnly = checkEnv({ ...LIVE, NEXT_PUBLIC_SENTRY_DSN: "", ALERT_WEBHOOK_URL: "https://hooks.slack.com/x" }).launch.join("\n");
    expect(chatOnly).not.toMatch(/Nobody is told/);
  });

  it("treats broken settings as errors everywhere", () => {
    const { errors } = checkEnv({ ...LIVE, PAYMENT_PROVIDER: "stripe", SMS_PROVIDER: "msg91", MSG91_TEMPLATE_ID: "", TURNSTILE_SECRET_KEY: "", DATABASE_URL: "" });
    expect(errors).toHaveLength(4);
    expect(checkEnv({ ...LIVE, SMS_PROVIDER: "carrier-pigeon" }).errors).toEqual([]);
  });

  it("refuses to start with demo settings only once LAUNCHED=true", () => {
    const demo = { ...LIVE, OTP_DEV_MODE: "true" };
    expect(() => assertEnv({ ...demo, LAUNCHED: "true" })).toThrow(/LAUNCHED=true/);
  });

  it("refuses live Razorpay keys and LAUNCHED outside production (D-076)", () => {
    for (const APP_ENV of ["staging", "preview", ""]) {
      const { errors } = checkEnv({ ...LIVE, APP_ENV, LAUNCHED: "true" });
      expect(errors.join("\n")).toMatch(/Live Razorpay keys/);
      expect(errors.join("\n")).toMatch(/LAUNCHED=true on/);
    }
    expect(checkEnv({ ...LIVE, APP_ENV: "staging", RAZORPAY_KEY_ID: "rzp_test_abc" }).errors).toEqual([]);
  });

  it("an unknown APP_ENV is an error, and non-production is a launch item", () => {
    expect(checkEnv({ ...LIVE, APP_ENV: "prod" }).errors.join("\n")).toMatch(/APP_ENV "prod"/);
    expect(checkEnv({ ...LIVE, APP_ENV: "staging", RAZORPAY_KEY_ID: "rzp_test_x" }).launch.join("\n")).toMatch(/isn't marked as the live store/);
  });
});
