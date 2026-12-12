import { asAdmin, asCustomer, expect, test } from "./journey";

/** ACC: pages are refused to people who aren't allowed (map.ts → ACC, PERMISSIONS). */

test("a guest is asked to log in", async ({ j, page }) => {
  await j.step("ACC-1", async () => {
    for (const path of ["/account", "/orders", "/checkout", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/[/]/g, "%2F")}`));
      await expect(page.getByLabel("Mobile number")).toBeVisible();
    }
  });
});

test("a customer can't open the admin", async ({ j, page }, info) => {
  await j.step("ACC-2", async () => {
    await asCustomer(page, info);
    await page.goto("/admin").catch(() => {}); // the redirect can abort the navigation itself
    await expect(page).toHaveURL((u) => !u.pathname.startsWith("/admin"));
  });
});

test("an admin who isn't the owner can't open owner pages", async ({ j, page }) => {
  await j.step("ACC-3", async () => {
    await asAdmin(page, "/admin/activity");
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("link", { name: "Activity log" })).toHaveCount(0);
  });
});
