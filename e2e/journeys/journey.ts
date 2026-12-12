import { existsSync, readFileSync } from "node:fs";
import { test as base, expect, type Page, type TestInfo } from "@playwright/test";
import { auditPage, type Finding, type Screen } from "./audit";
import { stepById } from "./map";
import { adminLogin, finishLogin } from "../helpers";
import { JOURNEY_PHONES } from "../constants";

/**
 * The journey fixture. Specs use `test` from here and wrap every user action in `j.step("ID", …)`:
 *
 *   test("admin adds a product", async ({ j, page }) => {
 *     await j.step("ADM-2", async () => { … });
 *   });
 *
 * Each step: checks the id is in map.ts, records console errors / crashes / failed requests while it runs,
 * then audits the page (audit.ts), takes a full-page screenshot and attaches both for reporter.ts.
 * A failed assertion still gets its screenshot and is reported as a `step-failed` finding.
 */

/** The attachment a step leaves for the reporter. */
export type StepRecord = { id: string; status: "passed" | "failed"; url: string; error?: string; findings: Finding[] };

export const SCREEN: Record<string, Screen> = { phone: "phone", tablet: "tablet", desktop: "desktop" };

export class Journey {
  private runtime: Finding[] = [];
  constructor(readonly page: Page, private info: TestInfo) {
    const origin = new URL(String(info.project.use.baseURL)).origin;
    page.on("pageerror", (e) => this.runtime.push({ kind: "page-crash", severity: "high", message: `Uncaught error in the page: ${e.message}` }));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const text = m.text();
      if (/^Failed to load resource/.test(text)) return; // the response handler reports these with the URL
      this.runtime.push({ kind: "console-error", severity: /Content Security Policy|Refused to/.test(text) ? "high" : "medium", message: `Console error: ${text.slice(0, 300)}` });
    });
    page.on("response", (r) => {
      const url = r.url();
      if (!url.startsWith(origin)) return;
      const path = new URL(url).pathname;
      if (r.status() >= 500) this.runtime.push({ kind: "server-error", severity: "high", message: `${r.status()} from ${r.request().method()} ${path}` });
      else if (r.status() === 404 && r.request().resourceType() !== "document") this.runtime.push({ kind: "missing-file", severity: "medium", message: `404 for ${r.request().resourceType()} ${path}` });
    });
  }

  /** phone / tablet / desktop: the project this test runs in. */
  get screen(): Screen {
    return SCREEN[this.info.project.name] ?? "desktop";
  }

  /** A value unique to this screen size, so the three runs don't trip over each other's data. */
  tag(s: string) {
    return `${s} ${this.info.project.name[0].toUpperCase()}${this.info.project.name.slice(1)}`;
  }

  /**
   * `soft: true` for a check whose failure shouldn't stop the journey (e.g. result order): the step is still
   * reported as failed, but the steps after it run.
   */
  async step(id: string, fn: () => Promise<void>, opts: { audit?: boolean; soft?: boolean } = {}) {
    const def = stepById(id);
    await base.step(`${id} · ${def.title}`, async () => {
      this.runtime = [];
      let error: unknown;
      try {
        await fn();
      } catch (e) {
        error = e;
      }
      await this.page.waitForLoadState("domcontentloaded").catch(() => {});
      const findings = [...this.runtime];
      if (opts.audit !== false && !this.page.isClosed()) findings.push(...(await auditPage(this.page, this.screen).catch(() => [])));
      const shot = this.info.outputPath(`${id}.png`);
      if (await this.page.screenshot({ path: shot, fullPage: true }).then(() => true, () => false)) {
        await this.info.attach(`journey-shot:${id}`, { path: shot, contentType: "image/png" });
      }
      const record: StepRecord = {
        id,
        status: error ? "failed" : "passed",
        url: this.page.isClosed() ? "" : this.page.url(),
        error: error ? String((error as Error).message ?? error).replace(/\u001b\[[0-9;]*m/g, "").slice(0, 1500) : undefined,
        findings,
      };
      await this.info.attach(`journey-step:${id}`, { body: JSON.stringify(record), contentType: "application/json" });
      if (error && !opts.soft) throw error;
    });
  }
}

export const test = base.extend<{ j: Journey }>({
  j: async ({ page }, provide, info) => {
    await provide(new Journey(page, info)); // Playwright's `use`, renamed: the React hooks lint rule misreads it
  },
});
export { expect };

// ── Signing in as each role ──────────────────────────────────────────────────────────────────────────────
// Login codes are limited (one per number per 30 s, ten per IP an hour), so each role logs in once per
// screen size and later tests reuse the saved cookies.

/** One customer per screen size: their carts and orders stay separate. */
export const JOURNEY_CUSTOMERS: Record<string, string> = { phone: JOURNEY_PHONES[0], tablet: JOURNEY_PHONES[1], desktop: JOURNEY_PHONES[2] };

const customerState = (info: TestInfo) => `e2e/.auth/journey-customer-${info.project.name}.json`;

/** Sign the page in as this screen size's customer (reusing the session saved by an earlier test). */
export async function asCustomer(page: Page, info: TestInfo, opts: { next?: string; name?: string } = {}) {
  const file = customerState(info);
  if (existsSync(file)) {
    await page.context().addCookies(JSON.parse(readFileSync(file, "utf8")).cookies);
    await page.goto("/account");
    if (new URL(page.url()).pathname === "/account") {
      if (opts.next) await page.goto(opts.next);
      return;
    }
    await page.context().clearCookies();
  }
  await page.goto(`/login${opts.next ? `?next=${encodeURIComponent(opts.next)}` : ""}`);
  await finishLogin(page, JOURNEY_CUSTOMERS[info.project.name], { name: opts.name ?? "Journey Customer" });
  await saveCustomer(page, info);
}

/** Save the signed-in customer's cookies for later tests (call after logging in on the page itself). */
export async function saveCustomer(page: Page, info: TestInfo) {
  await page.context().storageState({ path: customerState(info) });
}

export async function asAdmin(page: Page, next = "/admin") {
  await adminLogin(page, next);
  if (new URL(page.url()).pathname !== new URL(next, "http://x").pathname) await page.goto(next);
}

/** Open an admin page through the menu, the way a person would (a drawer on phones and tablets). */
export async function adminMenu(page: Page, label: string) {
  const open = page.getByRole("button", { name: "Open menu" });
  const drawer = await open.isVisible();
  if (drawer) await open.click();
  const menu = page.locator("aside[aria-label='Admin menu']");
  await menu.getByRole("link", { name: label, exact: false }).first().click();
  // Let the drawer finish sliding away, or the checks see it over the page.
  if (drawer) await expect.poll(async () => { const b = await menu.boundingBox(); return b ? b.x + b.width : 0; }).toBeLessThanOrEqual(0);
}
