import { expect, test } from "@playwright/test";
import { adminLogin, visible } from "./helpers";

/**
 * Store pages read catalog data from a cache (P4.1, D-078). These check the two ways that could go wrong:
 * an admin's change not reaching the store, and the cart badge not updating once actions stop clearing the
 * whole site. Uses "Mini Pack 12" (seeded at ₹1,299), which the checkout spec doesn't buy.
 */
test.describe.configure({ mode: "serial" });

const NAME = "Mini Pack 12";
let productPath = "";

test("a guest's cart badge updates after adding to cart", async ({ page }) => {
  await page.goto("/products?category=backpacks");
  const card = page.locator('a.group[href^="/products/"]').filter({ hasText: NAME });
  productPath = (await card.getAttribute("href"))!;
  await page.goto(productPath);
  await expect(page.getByText("₹1,299").first()).toBeVisible();

  const cartTab = page.locator('nav.fixed a[href="/cart"]');
  await expect(cartTab).not.toContainText("1");
  await visible(page.getByRole("button", { name: "Add to cart" })).click();
  await expect(visible(page.getByRole("button", { name: "Added" }))).toBeVisible();
  await expect(cartTab).toContainText("1");
});

test("an admin's price change shows in the store at once", async ({ page }) => {
  // Visit as a shopper first so the cached copy exists.
  await page.goto(productPath);
  await expect(page.getByText("₹1,299").first()).toBeVisible();

  await adminLogin(page, "/admin/products");
  await page.goto("/admin/products");
  // The admin is desktop-first (D-029): on a phone-sized screen its menu covers the table, so open the editor by its link.
  await page.goto((await page.getByRole("link", { name: `Edit ${NAME}` }).getAttribute("href"))!);
  await page.getByLabel("Selling price (₹)").fill("1199");
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await page.waitForURL((u) => u.pathname === "/admin/products");

  await page.goto(productPath);
  await expect(page.getByText("₹1,199").first()).toBeVisible();
  await page.goto("/products?category=backpacks");
  await expect(page.locator('a.group[href^="/products/"]').filter({ hasText: NAME })).toContainText("₹1,199");
});
