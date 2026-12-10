import { addToCartFromProductPage, expect, FIRST_VISIT_TIMEOUT_MS, openPage, PRODUCTS, test } from "./fixtures";

const { calderCan, sottoOne } = PRODUCTS;

test.describe("mobile", { tag: "@mobile" }, () => {
  test("the menu opens and navigates to a category", async ({ page }) => {
    await openPage(page, "/");
    await page.getByRole("banner").getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu).toBeVisible();
    const speakers = menu.getByRole("navigation").getByRole("link", { name: /^Speakers\b/ });
    await expect(speakers).toHaveAttribute("href", "/shop/speakers");
    await speakers.click();

    await expect(page).toHaveURL(/\/shop\/speakers$/);
    await expect(menu).toBeHidden();
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("Speakers", {
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });
  });

  test("a product page adds to the cart", async ({ page }) => {
    const drawer = await addToCartFromProductPage(page, sottoOne);
    await expect(drawer).toHaveAccessibleName(/\b1 item\b/);
    await expect(drawer.getByRole("link", { name: /check out/i })).toBeVisible();
  });

  test("the checkout fits the screen without sideways scrolling", async ({ page }) => {
    await addToCartFromProductPage(page, calderCan);
    const main = await openPage(page, "/checkout");
    await expect(main.getByRole("button", { name: /place order/i })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
});
