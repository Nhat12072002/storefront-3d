import { cartDrawer, expect, FIRST_VISIT_TIMEOUT_MS, openProduct, PRODUCTS, test } from "./fixtures";

const { sottoOne } = PRODUCTS;

test.describe("wishlist", () => {
  test("a guest saves a product, finds it on the wishlist and moves it to the cart", async ({ page }) => {
    const top = await openProduct(page, sottoOne);
    const heart = top.getByRole("button", { name: new RegExp(`${sottoOne.name}.*wishlist`) });
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    // The heart answers at once; the save is done when the server has answered.
    await expect(heart).not.toHaveAttribute("aria-busy", "true");
    const headerWishlist = page.getByRole("banner").getByRole("link", { name: /^Wishlist\b/ });
    await expect(headerWishlist).toHaveAccessibleName(/\b1 item\b/);

    await headerWishlist.click();
    await expect(page).toHaveURL(/\/wishlist$/);
    const main = page.getByRole("main");
    const saved = main.getByRole("list", { name: /^Wishlist\b/ });
    await expect(saved.getByRole("link", { name: sottoOne.name, exact: true })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });

    await saved.getByRole("button", { name: "Move to cart" }).click();
    const drawer = cartDrawer(page);
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: sottoOne.name, exact: true })).toBeVisible();
    await expect(drawer).toHaveAccessibleName(/\b1 item\b/);

    await drawer.getByRole("button", { name: "Close" }).click();
    await expect(saved).toBeHidden();
    await expect(headerWishlist).toHaveAccessibleName("Wishlist");
  });
});
