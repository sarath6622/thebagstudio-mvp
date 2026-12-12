import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { DELETING_CUSTOMER_PHONE } from "./constants";
import { login } from "./helpers";

/** Policy pages, the notice before login, and a customer's own data: download, then delete (plan P5.1, D-081). */

test("every policy page opens from the footer, and the login page shows the notice", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  for (const [link, heading] of [
    ["Contact us", "Contact us"],
    ["Shipping", "Shipping policy"],
    ["Returns & refunds", "Returns, cancellations and refunds"],
    ["Privacy", "Privacy notice"],
    ["Terms", "Terms of use"],
  ]) {
    await footer.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }

  await page.goto("/login");
  await expect(page.getByText("By continuing, you agree to our")).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy notice" })).toHaveAttribute("href", "/privacy");
});

test("a customer downloads their data, then deletes their account", async ({ page }) => {
  await login(page, DELETING_CUSTOMER_PHONE, { name: "Leaving Customer" });
  await page.goto("/account");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download my data" }).click()]);
  const data = JSON.parse(readFileSync((await download.path())!, "utf8"));
  expect(data.account).toMatchObject({ phone: `+91${DELETING_CUSTOMER_PHONE}`, name: "Leaving Customer", privacyNoticeVersion: expect.any(String) });

  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Type DELETE to confirm").fill("delete");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL("**/account-deleted");
  await expect(page.getByRole("heading", { name: "Your account has been deleted" })).toBeVisible();

  // Signed out for real: the session cookie is gone, so the account page asks to log in.
  expect((await page.context().cookies()).some((c) => /tbs_sid/.test(c.name))).toBe(false);
  await page.goto("/account");
  await page.waitForURL((u) => u.pathname === "/login");
});
