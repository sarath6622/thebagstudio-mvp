import { expect, test } from "@playwright/test";
import { CUSTOMER_PHONE, OTHER_CUSTOMER_PHONE } from "./constants";
import { adminLogin, login, openFirstProduct, visible } from "./helpers";

/**
 * The money path, end to end (plan P3.2): a customer logs in, buys a bag, pays with the test gateway; the
 * admin sees the confirmed order and ships it; the customer sees it shipped. Serial: each step uses the last.
 */
test.describe.configure({ mode: "serial" });

const CUSTOMER_STATE = "e2e/.auth/customer.json";
let orderPath = "";
let orderNumber = "";

test("a customer buys a bag and pays", async ({ page }) => {
  // India Post is outside our control: answer the PIN lookup the way our /api/pincode route does.
  await page.route("**/api/pincode/682001", (r) => r.fulfill({ json: { city: "Ernakulam", state: "Kerala" } }));

  await login(page, CUSTOMER_PHONE, { name: "E2E Customer" });

  await openFirstProduct(page);
  const productName = (await page.locator("h1").first().textContent())!.trim();
  await visible(page.getByRole("button", { name: "Add to cart" })).click();
  await expect(visible(page.getByRole("button", { name: "Added" }))).toBeVisible();

  await page.goto("/cart");
  await expect(page.getByText(productName).first()).toBeVisible();
  await visible(page.getByRole("link", { name: /checkout/i })).click();

  await page.waitForURL(/\/checkout/);
  await page.getByLabel("Full name").fill("E2E Customer");
  await page.getByLabel("Mobile number").fill(CUSTOMER_PHONE);
  await page.getByLabel("Flat, house no., building, street").fill("12 Test Road");
  await page.getByLabel("PIN code").fill("682001");
  await expect(page.getByLabel("City")).toHaveValue("Ernakulam"); // autofilled from the PIN
  await visible(page.getByRole("button", { name: /Continue to payment/ })).click();

  await page.waitForURL(/\/pay\//);
  await expect(page.getByText("Test payment gateway")).toBeVisible();
  await page.getByRole("button", { name: /^Pay ₹/ }).click();

  await page.waitForURL(/\/orders\/[^/?]+\?placed=1/);
  await expect(page.getByText("Confirmed").first()).toBeVisible();
  orderPath = new URL(page.url()).pathname;
  orderNumber = (await page.getByText(/TBS-[A-Z0-9]+/).first().textContent())!.match(/TBS-[A-Z0-9]+/)![0];
  expect(orderNumber).toMatch(/^TBS-/);
  await page.context().storageState({ path: CUSTOMER_STATE }); // the last test comes back as this customer
});

test("another customer can't open that order, or the admin", async ({ page }) => {
  await login(page, OTHER_CUSTOMER_PHONE, { name: "Someone Else" });
  await page.goto(orderPath);
  // The not-found page (sent as 200: the route streams behind its loading skeleton, D-045).
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByText(orderNumber)).toHaveCount(0);
  await page.goto(`${orderPath}/invoice`); // nor its tax invoice (D-082)
  await expect(page.getByText("This page could not be found.")).toBeVisible();

  await page.goto("/admin");
  await expect(page).toHaveURL((u) => !u.pathname.startsWith("/admin"));
});

test("the admin sees the paid order and ships it", async ({ page }) => {
  const orderId = orderPath.split("/").pop()!;
  await adminLogin(page, `/admin/orders/${orderId}`);
  await page.goto(`/admin/orders/${orderId}`);
  await expect(page.getByText(orderNumber).first()).toBeVisible();
  await expect(page.getByText("Confirmed").first()).toBeVisible();

  await page.getByLabel("Courier").fill("DTDC");
  await page.getByLabel("Tracking number").fill("E2E123456789");
  await page.getByRole("button", { name: "Save & ship" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Shipped").first()).toBeVisible();
  // Shipping issued the GST tax invoice (D-082): Kerala → Kerala, so CGST + SGST.
  await expect(page.getByRole("link", { name: /^TBS\/\d\d-\d\d\/\d{5}$/ })).toBeVisible();
  await page.goto(`/admin/orders/${orderId}/invoice`);
  await expect(page.getByText("Tax invoice", { exact: true })).toBeVisible();
  await expect(page.getByText("Place of supply: Kerala (32)")).toBeVisible();
  await expect(page.getByText("CGST", { exact: true })).toBeVisible();
  await page.goto(`/admin/orders/${orderId}`);

  // Forms that stay on the page must finish (on production builds they hung on "Saving…" before v0.18.0, D-072).
  await page.getByPlaceholder("e.g. Customer asked for gift wrap").fill("Gift wrap please");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("button", { name: "Save note" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
});

test("the customer sees it shipped, with tracking", async ({ browser }) => {
  // Same signed-in customer (a second login within a minute is refused by the code cooldown).
  const page = await (await browser.newContext({ storageState: CUSTOMER_STATE })).newPage();
  await page.goto(orderPath);
  await expect(page.getByText("Shipped").first()).toBeVisible();
  await expect(page.getByText("E2E123456789")).toBeVisible();

  // Their own tax invoice, from the order page.
  await page.getByRole("link", { name: "Tax invoice" }).click();
  await expect(page).toHaveURL(/\/invoice$/);
  await expect(page.getByText("Tax invoice", { exact: true })).toBeVisible();
  await expect(page.getByText(orderNumber, { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
});
