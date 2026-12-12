import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/**
 * The journey suite (`npm run test:journeys`): every user journey in e2e/journeys/map.ts on a phone, a tablet
 * and a desktop screen, with layout checks and a screenshot after every step. Same throwaway database and
 * server as `npm run test:e2e` (scripts/test-e2e.mjs). Unlike the E2E gate it's a survey: findings go into
 * journey-report/index.html and, from there, into GitHub issues (`npm run journeys:issues`).
 *
 * One screen size only: `npm run test:journeys -- --project=phone`. One journey: `-- --grep ADM`.
 */
export default defineConfig({
  ...base,
  testDir: "e2e/journeys",
  testIgnore: [],
  timeout: 300_000, // a whole journey per test, and `next dev` compiles each page on its first visit
  reporter: [["list"], ["./e2e/journeys/reporter.ts"]],
  outputDir: "test-results/journeys",
  projects: [
    { name: "phone", use: { ...devices["iPhone 13"], browserName: "chromium" } }, // 390×844
    { name: "tablet", use: { ...devices["iPad Mini"], browserName: "chromium" } }, // 768×1024
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  use: {
    baseURL: base.use?.baseURL,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
    actionTimeout: 15_000, // a stuck click fails in 15 s with the reason, instead of eating the whole test
    navigationTimeout: 30_000,
  },
});
