import { existsSync, readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { totpCode } from "../src/lib/totp";
import { ADMIN_DEMO_PIN, ADMIN_PHONE, ADMIN_TOTP_SECRET } from "./constants";

/** Visible element among duplicates (the store renders some buttons twice: desktop column + phone bar). */
export const visible = <T extends { filter(o: { visible: boolean }): T; first(): T }>(l: T) => l.filter({ visible: true }).first();

/**
 * Log in with a phone number. Customers (and admins on `next dev`) get the code on screen in demo mode;
 * on a production build admins' codes are hidden, so the admin PIN is typed instead.
 * A new customer is asked for a name.
 */
export async function login(page: Page, phone: string, opts: { next?: string; name?: string } = {}) {
  await page.goto(`/login${opts.next ? `?next=${encodeURIComponent(opts.next)}` : ""}`);
  await finishLogin(page, phone, opts);
}

/** The rest of `login`, on a login page the test already reached (e.g. by tapping Checkout). */
export async function finishLogin(page: Page, phone: string, opts: { name?: string } = {}) {
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByRole("button", { name: "Get OTP" }).click();
  const otp = page.getByLabel("One-time password");
  await expect(otp).toBeVisible();
  const shown = page.locator("button.font-mono");
  if (await shown.isVisible().catch(() => false)) await shown.click();
  else await otp.fill(ADMIN_DEMO_PIN); // 6 digits submit by themselves
  await expect(page.getByLabel("One-time password")).toBeHidden();
  const nameBox = page.getByPlaceholder("Your name");
  if (opts.name && (await nameBox.isVisible().catch(() => false))) {
    await nameBox.fill(opts.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(nameBox).toBeHidden();
  }
}

const ADMIN_STATE = "e2e/.auth/admin.json";

/**
 * Admin login: phone code, then the authenticator code computed from the test admin's secret.
 * Specs share one admin session per run: a second login code for the same number within 30 s is refused
 * (resend cooldown). A session saved by an earlier run points at a wiped database, so it falls back to logging in.
 */
export async function adminLogin(page: Page, next = "/admin") {
  if (existsSync(ADMIN_STATE)) {
    await page.context().addCookies(JSON.parse(readFileSync(ADMIN_STATE, "utf8")).cookies);
    await page.goto(next);
    if (new URL(page.url()).pathname.startsWith("/admin")) return;
    await page.context().clearCookies();
  }
  await login(page, ADMIN_PHONE, { next });
  await page.waitForURL(/\/login\/2fa/);
  await page.getByLabel("Authenticator code").fill(totpCode(ADMIN_TOTP_SECRET));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((u) => u.pathname.startsWith("/admin"));
  await page.context().storageState({ path: ADMIN_STATE });
}

/** From the product list, open the first product card (not a category or filter link). */
export async function openFirstProduct(page: Page) {
  await page.goto("/products");
  const card = page.locator('a.group[href^="/products/"]').first();
  const href = (await card.getAttribute("href"))!;
  await card.click();
  await page.waitForURL((u) => u.pathname === href);
  await expect(page.locator("h1").first()).toBeVisible();
}
