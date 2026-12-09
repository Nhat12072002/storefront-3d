import {
  addToCartFromProductPage,
  expect,
  FIRST_VISIT_TIMEOUT_MS,
  openPage,
  PRODUCTS,
  test,
  uniqueEmail,
} from "./fixtures";

const { calderCan } = PRODUCTS;

const SHOPPER = {
  firstName: "Guest",
  lastName: "Shopper",
  street: "1 Market Street",
  postalCode: "94105",
  city: "San Francisco",
  state: "California",
} as const;

test.describe("checkout", () => {
  test("a guest places an order with the demo payment and tracks it", async ({ page }) => {
    // Up to five routes may compile on a cold dev server; a warm run takes a fraction of this.
    test.setTimeout(120_000);
    const email = uniqueEmail("guest");

    await test.step("from a cart line to the checkout", async () => {
      const drawer = await addToCartFromProductPage(page, calderCan);
      await drawer.getByRole("link", { name: "View cart" }).click();
      await expect(page).toHaveURL(/\/cart$/);
      const summary = page.getByRole("main").getByRole("complementary", { name: /summary/i });
      await summary.getByRole("link", { name: /check out/i }).click();
      await expect(page).toHaveURL(/\/checkout$/);
    });

    const main = page.getByRole("main");
    const placeOrder = main.getByRole("button", { name: /place order/i });
    const emailField = main.getByRole("textbox", { name: "Email", exact: true });
    const terms = main.getByRole("checkbox", { name: /accept the terms/i });

    await test.step("an empty submit puts errors under the fields", async () => {
      await expect(placeOrder).toBeEnabled({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await placeOrder.click();
      await expect(emailField).toHaveAttribute("aria-invalid", "true", { timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(emailField).toBeFocused();
      await expect(emailField).toHaveAccessibleDescription(/\S/);
      for (const name of ["First name", "Last name", "Street address", "Postal code", "City"]) {
        await expect(main.getByRole("textbox", { name, exact: true })).toHaveAttribute("aria-invalid", "true");
      }
      await expect(terms).toHaveAttribute("aria-invalid", "true");
      await expect(main.getByRole("alert")).toBeVisible();
    });

    await test.step("fill the form as a guest and place the order", async () => {
      await emailField.fill(email);
      await main.getByRole("textbox", { name: "First name", exact: true }).fill(SHOPPER.firstName);
      await main.getByRole("textbox", { name: "Last name", exact: true }).fill(SHOPPER.lastName);
      await main.getByRole("textbox", { name: "Street address", exact: true }).fill(SHOPPER.street);
      await main.getByRole("textbox", { name: "Postal code", exact: true }).fill(SHOPPER.postalCode);
      await main.getByRole("textbox", { name: "City", exact: true }).fill(SHOPPER.city);
      await expect(main.getByRole("combobox", { name: "Country" })).toHaveValue("US");
      await main.getByRole("combobox", { name: "State" }).selectOption({ label: SHOPPER.state });

      // The state prices shipping and tax: wait for the methods of this address, one of them chosen.
      const methods = main.getByRole("group", { name: /shipping method/i });
      await expect(methods.getByRole("radio", { checked: true })).toHaveCount(1, { timeout: FIRST_VISIT_TIMEOUT_MS });

      await terms.check();
      await expect(placeOrder).toBeEnabled();
      await placeOrder.click();
      await expect(page).toHaveURL(/\/checkout\/success\?order=/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    const orderNumber = new URL(page.url()).searchParams.get("order") ?? "";
    expect(orderNumber).toMatch(/^SOT-[A-Z0-9]+$/);

    await test.step("the confirmation shows the order", async () => {
      const confirmation = page.getByRole("main");
      await expect(confirmation.getByRole("heading", { level: 1 })).toContainText(SHOPPER.firstName, {
        timeout: FIRST_VISIT_TIMEOUT_MS,
      });
      await expect(confirmation).toContainText(orderNumber);
      await expect(confirmation).toContainText(email);
    });

    await test.step("track the order with its number and email", async () => {
      const tracker = await openPage(page, "/track-order");
      await tracker.getByRole("textbox", { name: "Order number", exact: true }).fill(orderNumber);
      await tracker.getByRole("textbox", { name: "Email", exact: true }).fill(email);
      await tracker.getByRole("button", { name: /find the order/i }).click();
      await expect(tracker.getByRole("heading", { name: /order found/i })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(tracker).toContainText(orderNumber);
      await expect(tracker).toContainText(SHOPPER.street);
    });
  });

  test("the cart drawer's Check out link opens a usable checkout", async ({ page }) => {
    const drawer = await addToCartFromProductPage(page, calderCan);
    await drawer.getByRole("link", { name: /check out/i }).click();
    await expect(page).toHaveURL(/\/checkout$/);
    const emailField = page.getByRole("main").getByRole("textbox", { name: "Email", exact: true });
    await emailField.fill("someone@example.com", { timeout: 10_000 });
    await expect(emailField).toHaveValue("someone@example.com");
  });
});
