import { adminMenu, asAdmin, expect, test } from "./journey";

/** TOUR: every page in the admin menu opens, through the menu, on every screen size (map.ts → TOUR). */

const PAGES: [step: string, menu: string, heading: string, path: RegExp][] = [
  ["TOUR-1", "Dashboard", "Dashboard", /\/admin$/],
  ["TOUR-2", "Reports", "Sales reports", /\/admin\/reports/],
  ["TOUR-3", "Orders", "Orders", /\/admin\/orders/],
  ["TOUR-4", "Customers", "Customers", /\/admin\/customers/],
  ["TOUR-5", "Payment issues", "Payment issues", /\/admin\/payments/],
  ["TOUR-6", "Products", "Products", /\/admin\/products/],
  ["TOUR-7", "Categories", "Categories", /\/admin\/categories/],
  ["TOUR-8", "Reviews", "Reviews", /\/admin\/reviews/],
  ["TOUR-9", "Admins & security", "Admins & security", /\/admin\/team/],
];

test("every admin page opens from the menu", async ({ j, page }) => {
  await asAdmin(page, "/admin/reviews"); // start elsewhere so Dashboard is a real menu tap
  for (const [step, menu, heading, path] of PAGES) {
    await j.step(step, async () => {
      await adminMenu(page, menu);
      await page.waitForURL(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();

      if (step === "TOUR-2") {
        const picker = page.getByRole("button", { name: /date|range|last|today|this/i }).first();
        if (await picker.isVisible()) {
          await picker.click();
          await page.keyboard.press("Escape");
        }
      }
      // Open the first row's detail page, where there is one.
      if (step === "TOUR-3" || step === "TOUR-4" || step === "TOUR-6") {
        const first = page.locator("table tbody tr").first().locator("a[href^='/admin/']").first();
        if (await first.count()) {
          await first.click();
          await page.waitForURL(/\/admin\/\w+\/[^/?]+$/);
          await expect(page.locator("h1").first()).toBeVisible();
        }
      }
    }, { soft: true }); // each page stands alone: one broken page shouldn't hide the others
  }
});
