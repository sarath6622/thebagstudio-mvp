import { CUSTOMER_PHONE } from "../constants";
import { visible } from "../helpers";
import { JOURNEY_CUSTOMERS, adminMenu, asAdmin, asCustomer, expect, saveCustomer, test } from "./journey";
import { finishLogin } from "../helpers";

/**
 * One connected story per screen size (map.ts → ADM, BUY, FUL, AFT, MOD): the admin lists a new product,
 * a shopper buys two, the admin ships them, the customer reviews it, the admin hides the review and retires
 * the product. Serial: each test picks up where the last one stopped; a failure skips the rest.
 */
test.describe.configure({ mode: "serial" });

const PHOTO = "e2e/journeys/fixtures/tote.jpg";
/** What the story has made so far, per screen size (the three runs share one database). */
const made: Record<string, { product: string; slug?: string; orderId?: string; orderNumber?: string; review: string }> = {};
const story = (project: string) =>
  (made[project] ??= { product: `Journey Tote ${project}`, review: `Sturdy and roomy (${project})` });

test("ADM: the admin adds a new product", async ({ j, page }, info) => {
  const s = story(info.project.name);

  await j.step("ADM-1", async () => {
    await asAdmin(page, "/admin");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.locator("header").filter({ hasText: "Search" })).toHaveCount(0); // no shop header
  });

  await j.step("ADM-2", async () => {
    await adminMenu(page, "Products");
    await page.waitForURL(/\/admin\/products$/);
    await visible(page.getByRole("link", { name: "Add product" })).click();
    await page.waitForURL(/\/admin\/products\/new/);
    await expect(page.getByText("New product")).toBeVisible();
  });

  await j.step("ADM-3", async () => {
    await page.getByLabel("Product name").fill(s.product);
    await page.getByRole("combobox", { name: "Category" }).click();
    await page.getByRole("searchbox").fill("Totes");
    await page.getByRole("option", { name: "Totes", exact: true }).click();
    await page.getByLabel("Description").fill("A roomy canvas tote made by the journey test. Inside zip pocket, reinforced handles.");
    await expect(page.locator("h1").first()).toHaveText(s.product);
  });

  await j.step("ADM-4", async () => {
    await page.locator("input[type=file][accept^='image']").setInputFiles(PHOTO);
    await expect(page.getByRole("button", { name: "View photo larger" })).toHaveCount(1);
    await expect(page.getByText("Cover", { exact: true }).first()).toBeVisible();
  });

  await j.step("ADM-5", async () => {
    await page.getByLabel("Selling price (₹)").fill("1499");
    await page.getByLabel("MRP (₹)").fill("1999");
    await page.getByLabel("Stock (units)").fill("5");
    await page.getByLabel("HSN code").fill("4202");
    await page.getByRole("combobox", { name: "GST rate" }).click();
    await page.getByRole("option", { name: "18%" }).click();
    await expect(page.getByText("25% OFF", { exact: true })).toBeVisible();
    await expect(page.getByText("Only 5 left")).toBeVisible();
    await expect(page.getByText(/they save ₹500/)).toBeVisible();
  });

  await j.step("ADM-6", async () => {
    await page.getByRole("button", { name: "Create product" }).click();
    await page.waitForURL(/\/admin\/products$/);
    const row = page.locator("tr", { hasText: s.product });
    await expect(row).toBeVisible();
    s.slug = (await row.getByRole("link", { name: `View ${s.product} in store` }).getAttribute("href"))!.split("/").pop();
  });

  await j.step("ADM-7", async () => {
    await page.goto(`/products?q=${encodeURIComponent(s.product)}`);
    const card = page.locator("a.group[href^='/products/']", { hasText: s.product });
    await expect(card).toBeVisible();
    await expect(card.locator("img").first()).toBeVisible();
  });
});

test("BUY: a shopper finds it, logs in at checkout and pays", async ({ j, page }, info) => {
  const s = story(info.project.name);
  await page.route("**/api/pincode/682001", (r) => r.fulfill({ json: { city: "Ernakulam", state: "Kerala" } })); // India Post is outside our control

  await j.step("BUY-1", async () => {
    await page.goto("/products");
    const box = visible(page.getByRole("searchbox", { name: "Search products" }));
    if (!(await box.isVisible().catch(() => false))) await page.getByRole("button", { name: "Search products" }).click();
    await visible(page.getByRole("searchbox", { name: "Search products" })).fill(s.product);
    await visible(page.getByRole("searchbox", { name: "Search products" })).press("Enter");
    await page.locator("a.group[href^='/products/']", { hasText: s.product }).click();
    await page.waitForURL(`**/products/${s.slug}`);
    await expect(page.getByText("₹1,499").first()).toBeVisible();
    await expect(page.locator(".line-through", { hasText: "₹1,999" }).first()).toBeVisible();
    await expect(page.getByText(/only 5 left/i).first()).toBeVisible();
  });

  await j.step("BUY-2", async () => {
    await page.getByRole("button", { name: "Increase" }).first().click();
    await visible(page.getByRole("button", { name: "Add to cart" })).click();
    await expect(visible(page.getByRole("button", { name: "Added" }))).toBeVisible();
  });

  await j.step("BUY-3", async () => {
    await page.goto("/cart");
    await expect(page.getByText(s.product).first()).toBeVisible();
    await visible(page.getByRole("link", { name: /checkout/i })).click();
    await page.waitForURL(/\/login/);
    await finishLogin(page, JOURNEY_CUSTOMERS[info.project.name], { name: "Journey Customer" });
    await page.waitForURL(/\/checkout/);
    await saveCustomer(page, info);
    // The guest cart came along: phones show a collapsed "2 items" summary, wider screens list the product.
    await expect(visible(page.getByText(/2 items/).or(page.getByText(s.product)))).toBeVisible();
    await expect(visible(page.getByText("₹2,998"))).toBeVisible();
  });

  await j.step("BUY-4", async () => {
    await page.getByLabel("Full name").fill("Journey Customer");
    await page.getByLabel("Mobile number").fill(JOURNEY_CUSTOMERS[info.project.name] ?? CUSTOMER_PHONE);
    await page.getByLabel("Flat, house no., building, street").fill("12 Journey Road");
    await page.getByLabel("PIN code").fill("682001");
    await expect(page.getByLabel("City")).toHaveValue("Ernakulam");
  });

  await j.step("BUY-5", async () => {
    await visible(page.getByRole("button", { name: /Continue to payment/ })).click();
    await page.waitForURL(/\/pay\//);
    await page.getByRole("button", { name: /^Pay ₹/ }).click();
    await page.waitForURL(/\/orders\/[^/?]+\?placed=1/);
    await expect(page.getByText("Confirmed").first()).toBeVisible();
    await expect(page.getByText("₹2,998").first()).toBeVisible();
    s.orderId = new URL(page.url()).pathname.split("/").pop();
    s.orderNumber = (await page.locator("h1").first().textContent())!.match(/TBS-[A-Z0-9]+/)![0];
  });

  await j.step("BUY-6", async () => {
    await page.goto("/orders");
    await expect(page.getByRole("heading", { name: "Your orders" })).toBeVisible();
    await expect(page.locator(`a[href="/orders/${s.orderId}"]`)).toBeVisible();
    await page.goto("/cart");
    await expect(page.getByText("Your cart is empty")).toBeVisible();
  });
});

test("FUL: the admin ships the order", async ({ j, page }, info) => {
  const s = story(info.project.name);

  await j.step("FUL-1", async () => {
    await asAdmin(page, "/admin");
    await adminMenu(page, "Orders");
    await page.waitForURL(/\/admin\/orders/);
    await expect(page.locator("tr", { hasText: s.orderNumber! })).toBeVisible();
  });

  await j.step("FUL-2", async () => {
    await page.locator("tr", { hasText: s.orderNumber! }).getByRole("link").first().click();
    await page.waitForURL(`**/admin/orders/${s.orderId}`);
    await expect(page.getByText(s.orderNumber!).first()).toBeVisible();
    await expect(page.getByText(s.product).first()).toBeVisible();
    await expect(page.getByText("12 Journey Road").first()).toBeVisible();
  });

  await j.step("FUL-3", async () => {
    await page.getByLabel("Courier").fill("DTDC");
    await page.getByLabel("Tracking number").fill(`JRN${info.project.name.toUpperCase()}123`);
    await page.getByRole("button", { name: "Save & ship" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Shipped").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /^TBS\/\d\d-\d\d\/\d{5}$/ })).toBeVisible();
  });

  await j.step("FUL-4", async () => {
    await page.goto(`/admin/products?q=${encodeURIComponent(s.product)}`);
    await page.locator("tr", { hasText: s.product }).getByRole("link", { name: s.product, exact: true }).click();
    await expect(page.getByLabel("Stock (units)")).toHaveValue("3");
    await expect(page.getByText("Units sold").locator("..")).toContainText("2");
  });
});

test("AFT: the customer tracks the order and reviews the product", async ({ j, page }, info) => {
  const s = story(info.project.name);

  await j.step("AFT-1", async () => {
    await asCustomer(page, info, { next: `/orders/${s.orderId}` });
    await expect(page.getByText("Shipped").first()).toBeVisible();
    await expect(page.getByText(`JRN${info.project.name.toUpperCase()}123`)).toBeVisible();
  });

  await j.step("AFT-2", async () => {
    await page.getByRole("link", { name: "Tax invoice" }).click();
    await expect(page).toHaveURL(/\/invoice$/);
    await expect(page.getByText("Tax invoice", { exact: true })).toBeVisible();
    await expect(page.getByText("CGST", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  });

  await j.step("AFT-3", async () => {
    await page.goto(`/products/${s.slug}`);
    await page.getByRole("button", { name: "Write a customer review" }).click();
    await page.getByRole("button", { name: "5 stars" }).click();
    await page.getByLabel("Headline").fill(s.review);
    await page.getByLabel("Your review").fill("Carries a laptop, lunch and a bottle with room to spare.");
    await page.getByRole("button", { name: "Submit review" }).click();
    await expect(page.getByText("Thanks! Your review is live.")).toBeVisible();
    await expect(page.getByText(s.review).first()).toBeVisible();
  });

  await j.step("AFT-4", async () => {
    await page.goto("/account");
    await expect(visible(page.getByText("Journey Customer"))).toBeVisible();
    await expect(page.getByRole("heading", { name: "Signed-in devices" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Download my data" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
  });
});

test("MOD-1: the admin hides the review", async ({ j, page }, info) => {
  const s = story(info.project.name);
  await j.step("MOD-1", async () => {
    await asAdmin(page, "/admin");
    await adminMenu(page, "Reviews");
    await page.waitForURL(/\/admin\/reviews/);
    const row = page.locator("tr", { hasText: s.review });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Hide" }).click();
    await expect(row.getByText("Hidden", { exact: true })).toBeVisible();
  });
});

test("MOD-2: guests no longer see the hidden review", async ({ j, page }, info) => {
  const s = story(info.project.name);
  await j.step("MOD-2", async () => {
    await page.goto(`/products/${s.slug}`);
    await expect(page.locator("h1").first()).toHaveText(s.product);
    await expect(page.getByText(s.review)).toHaveCount(0);
  });
});

test("MOD-3: the admin takes the product off the store", async ({ j, page }, info) => {
  const s = story(info.project.name);
  await j.step("MOD-3", async () => {
    await asAdmin(page, `/admin/products?q=${encodeURIComponent(s.product)}`);
    await page.locator("tr", { hasText: s.product }).getByRole("link", { name: s.product, exact: true }).click();
    await page.getByRole("switch", { name: "Visible in store" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForURL(/\/admin\/products(\?|$)/);
    await page.goto(`/products/${s.slug}`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await page.goto(`/products?q=${encodeURIComponent(s.product)}`);
    await expect(page.locator("a.group[href^='/products/']", { hasText: s.product })).toHaveCount(0);
  });
});
