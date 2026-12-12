import { visible } from "../helpers";
import { expect, test } from "./journey";

/** GST: a guest browses, filters, searches and fills a cart (map.ts → GST). */
test.describe.configure({ mode: "serial" });

test("a guest browses the shop and fills a cart", async ({ j, page }) => {
  const filtersButton = page.getByRole("button", { name: /^Filters/ });
  const onPhone = () => filtersButton.isVisible();

  await j.step("GST-1", async () => {
    await page.goto("/");
    await expect(page.locator("a.group[href^='/products/']").first()).toBeVisible();
    if (j.screen === "phone") await expect(page.getByRole("link", { name: "Shop", exact: true })).toBeVisible();
  });

  await j.step("GST-2", async () => {
    await visible(page.getByRole("link", { name: "Totes", exact: true })).click();
    await page.waitForURL(/category=totes/);
    await expect(page.locator("a.group[href^='/products/']").first()).toBeVisible();
  });

  await j.step("GST-3", async () => {
    if (await onPhone()) await filtersButton.click();
    await expect(visible(page.getByRole("button", { name: "Colour", exact: true }))).toBeVisible();
    await visible(page.locator("button[title^='Beige (']")).click(); // the colour chips' title is "Beige (2)"
    await page.waitForURL(/color=/);
    if (await page.getByRole("button", { name: "Close filters" }).isVisible()) await page.getByRole("button", { name: /^Show \d+ result/ }).click();
    await expect(page.locator("a.group[href^='/products/']").first()).toBeVisible();
  });

  await j.step("GST-4", async () => {
    await visible(page.getByRole("button", { name: "Clear all" })).click();
    await expect(page).not.toHaveURL(/color=/);
  });

  await j.step("GST-5", async () => {
    await page.goto("/products");
    await visible(page.getByRole("combobox", { name: "Sort by" })).click();
    await page.getByRole("option", { name: /low to high/i }).click();
    await page.waitForURL(/sort=/);
    const prices = await page.locator("a.group[href^='/products/']").evaluateAll((cards) =>
      cards.slice(0, 6).map((c) => Number((c.textContent ?? "").match(/₹([\d,]+)/)?.[1].replace(/,/g, "") ?? 0)),
    );
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  await j.step("GST-6", async () => {
    const box = visible(page.getByRole("searchbox", { name: "Search products" }));
    if (!(await box.isVisible().catch(() => false))) await page.getByRole("button", { name: "Search products" }).click();
    await visible(page.getByRole("searchbox", { name: "Search products" })).fill("bottle");
    await visible(page.getByRole("searchbox", { name: "Search products" })).press("Enter");
    await page.waitForURL(/q=bottle/);
    const cards = (await page.locator("a.group[href^='/products/']").allTextContents()).map((n) => n.toLowerCase());
    expect(cards.length).toBeGreaterThan(0);
    // Products named "…bottle…" come before ones that only mention a bottle in their description.
    const named = cards.map((c) => c.includes("bottle"));
    const firstUnnamed = named.indexOf(false);
    expect(firstUnnamed === -1 || named.slice(firstUnnamed).every((n) => !n), `results in order: ${cards.map((c) => c.replace(/\d+% off/, "").slice(0, 30)).join(" | ")}`).toBe(true);
  }, { soft: true }); // a wrong order is reported, but the journey goes on

  await j.step("GST-7", async () => {
    await page.locator("a.group[href^='/products/']").first().click();
    await page.waitForURL(/\/products\/[^/?]+$/);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.locator(".line-through").filter({ hasText: "₹" }).first()).toBeVisible(); // MRP crossed out
    await expect(visible(page.getByRole("button", { name: "Add to cart" }))).toBeVisible();
    await expect(page.getByRole("link", { name: "Log in to write a review" })).toBeVisible();
  });

  await j.step("GST-8", async () => {
    await visible(page.getByRole("button", { name: "Add to cart" })).click();
    await expect(visible(page.getByRole("button", { name: "Added" }))).toBeVisible();
  });

  await j.step("GST-9", async () => {
    await page.goto("/cart");
    await expect(page.getByRole("heading", { name: "Shopping cart" })).toBeVisible();
    const total = visible(page.getByText(/^Subtotal \(\d+ items?\)/));
    await expect(total).toHaveText(/\(1 item\)/);
    await page.getByRole("button", { name: "Increase" }).first().click();
    await expect(total).toHaveText(/\(2 items\)/);
    await page.getByRole("button", { name: "Decrease" }).first().click();
    await expect(total).toHaveText(/\(1 item\)/);
  });

  await j.step("GST-10", async () => {
    await visible(page.getByRole("link", { name: /checkout/i })).click();
    await page.waitForURL(/\/login\?next=(%2F|\/)checkout/);
    await expect(page.getByLabel("Mobile number")).toBeVisible();
  });

  await j.step("GST-11", async () => {
    for (const [path, heading] of [
      ["/community", null],
      ["/releases", null],
      ["/contact", "Contact us"],
      ["/shipping", "Shipping policy"],
      ["/returns", "Returns, cancellations and refunds"],
      ["/privacy", "Privacy notice"],
      ["/terms", "Terms of use"],
    ] as const) {
      await page.goto(path);
      await expect(heading ? page.getByRole("heading", { level: 1, name: heading }) : page.locator("h1").first()).toBeVisible();
    }
  });
});
