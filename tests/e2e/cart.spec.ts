import { addToCartFromProductPage, centsIn, escapeRegExp, expect, formatUsd, PRODUCTS, test } from "./fixtures";

const { calderCan } = PRODUCTS;

test.describe("cart", () => {
  test("adding from a product page opens the drawer, and the line can be changed and removed", async ({ page }) => {
    const drawer = await addToCartFromProductPage(page, calderCan);
    await expect(drawer).toHaveAccessibleName(/\b1 item\b/);
    const line = drawer
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: calderCan.name, exact: true }) });
    const unitPrice = centsIn(await line.innerText());
    expect(unitPrice, "the line shows its price").not.toBeNull();
    const doubled = formatUsd((unitPrice ?? 0) * 2);

    await line.getByRole("button", { name: /^increase quantity/i }).click();
    await expect(line.getByRole("textbox", { name: /^quantity/i })).toHaveValue("2");
    await expect(drawer).toHaveAccessibleName(/\b2 items\b/);
    await expect(line).toContainText(doubled);
    // The subtotal under the lines follows the new quantity.
    await expect(drawer.getByRole("contentinfo")).toContainText(doubled);

    // The header's count follows too, and opens the same drawer again.
    await drawer.getByRole("button", { name: "Close" }).click();
    await expect(drawer).toBeHidden();
    const headerCart = page.getByRole("banner").getByRole("button", { name: /^Cart\b/ });
    await expect(headerCart).toHaveAccessibleName(/\b2 items\b/);
    await headerCart.click();
    await expect(drawer).toBeVisible();

    await line.getByRole("button", { name: new RegExp(`^Remove ${escapeRegExp(calderCan.name)}`) }).click();
    await expect(line).toHaveCount(0);
    await expect(drawer).toHaveAccessibleName("Cart");
    await expect(drawer.getByRole("link", { name: /check out/i })).toHaveCount(0);
  });

  test("the cart page shows the summary and applies a valid code, not an expired one", async ({ page }) => {
    const drawer = await addToCartFromProductPage(page, calderCan);
    await drawer.getByRole("link", { name: "View cart" }).click();
    await expect(page).toHaveURL(/\/cart$/);

    const main = page.getByRole("main");
    const lines = main.getByRole("list", { name: /^Cart\b/ });
    await expect(lines.getByRole("link", { name: calderCan.name, exact: true })).toBeVisible();
    const summary = main.getByRole("complementary", { name: /summary/i });
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("Subtotal");
    await expect(summary.getByRole("link", { name: /check out/i })).toHaveAttribute("href", "/checkout");

    const code = summary.getByRole("textbox", { name: /discount code/i });
    const apply = summary.getByRole("button", { name: "Apply" });
    await code.fill("EXPIRED15");
    await apply.click();
    await expect(code).toHaveAttribute("aria-invalid", "true");
    await expect(code).toHaveAccessibleDescription(/expired/i);
    await expect(summary.getByRole("button", { name: /EXPIRED15/ })).toHaveCount(0);

    await code.fill("WELCOME10");
    await apply.click();
    await expect(summary.getByRole("button", { name: /WELCOME10/ })).toBeVisible();
    await expect(summary).toContainText(/Discount \(WELCOME10\)/);
    await expect(summary).toContainText(/−\s?\$\d/);
  });
});
