import { defineConfig, devices } from "@playwright/test";
import { ADMIN_DEMO_PIN, E2E_PORT } from "./e2e/constants";

/**
 * Browser tests (plan P3.2). Run through `npm run test:e2e` (scripts/test-e2e.mjs prepares the database and
 * sets E2E_DATABASE_URL). Phone-sized, like most customers.
 * E2E_SERVER=prod runs a production build instead of `next dev` (auth redirects behave differently there, D-068).
 */
const prod = process.env.E2E_SERVER === "prod";
const baseURL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "e2e",
  testIgnore: "**/journeys/**", // the journey survey has its own config (playwright.journeys.config.ts)
  fullyParallel: false,
  workers: 1, // one shared database and server
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000, // `next dev` compiles each page on first visit
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    ...devices["iPhone 13"], // 390×844
    browserName: "chromium",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: prod ? `npx next build && npx next start -p ${E2E_PORT}` : `npx next dev -p ${E2E_PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
      DATABASE_URL_UNPOOLED: process.env.E2E_DATABASE_URL ?? "",
      PAYMENT_PROVIDER: "dummy",
      OTP_DEV_MODE: "true",
      SMS_PROVIDER: "console",
      ADMIN_DEMO_PIN,
      CSP_ENFORCE: "true", // the flows must work with the policy enforced
      TURNSTILE_SITE_KEY: "",
      TURNSTILE_SECRET_KEY: "",
      BLOB_READ_WRITE_TOKEN: "",
      NEXT_PUBLIC_SENTRY_DSN: "",
      ALERT_WEBHOOK_URL: "",
      RAZORPAY_KEY_ID: "",
      RAZORPAY_KEY_SECRET: "",
      RAZORPAY_WEBHOOK_SECRET: "",
      LAUNCHED: "",
    },
  },
});
