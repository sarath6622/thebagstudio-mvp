import { expect, test } from "@playwright/test";
import { openFirstProduct } from "./helpers";

/** Signed-out visitors are sent to log in, keeping where they were going. */
for (const path of ["/admin", "/account", "/orders", "/checkout"]) {
  test(`signed out: ${path} asks to log in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/[/]/g, "%2F")}`));
    await expect(page.getByLabel("Mobile number")).toBeVisible();
  });
}

test("the shop works with the Content Security Policy enforced (no blocked scripts)", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to (load|execute)/.test(m.text())) blocked.push(m.text());
  });
  await page.goto("/");
  await openFirstProduct(page);
  await expect(page.locator("h1").first()).toBeVisible();
  expect(blocked).toEqual([]);
});

test("the health check answers ok, uncached and without details (uptime monitor, P3.5)", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const body = await res.json();
  expect(body).toEqual({ status: "ok", checks: { database: "ok" }, ms: expect.any(Number) });
  expect((await request.head("/api/health")).status()).toBe(200);
});
