import { expect, FIRST_VISIT_TIMEOUT_MS, newCustomer, openPage, signUp, test } from "./fixtures";

test.describe("account", () => {
  test("a new account lands on its overview and signs out", async ({ page }) => {
    const customer = newCustomer("signup");
    await signUp(page, customer);

    const main = page.getByRole("main");
    await expect(main).toContainText(customer.email);
    const accountNav = main.getByRole("navigation", { name: "Account" });
    await expect(accountNav.getByRole("link", { name: /Overview/ })).toHaveAttribute("aria-current", "page");

    // Another tab of this browser shows the account too. Wait until its scripts have run (no request
    // for a while), so it listens for the sign-out.
    const otherTab = await page.context().newPage();
    await expect(await openPage(otherTab, "/account")).toContainText(customer.email);
    await otherTab.waitForLoadState("networkidle");

    // Sign out from a page loaded as a document, with the overview one step before it in the history.
    const orders = await openPage(page, "/account/orders");
    await orders.getByRole("navigation", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: FIRST_VISIT_TIMEOUT_MS });

    // The other tab reloads, and the server sends it to sign in.
    await expect(otherTab).toHaveURL(/\/account\/sign-in\?next=%2Faccount$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(otherTab.getByText(customer.email)).toHaveCount(0);
    await otherTab.close();
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });

    // Back shows nothing of the account: the home page took the orders page's place in the history, and
    // the overview entry before it asks the server again, which sends the signed-out visitor to sign in.
    // (The no-store header itself is checked in tests/integration/proxy-gate.test.ts.) On a history
    // navigation Chrome may reuse a redirect it stored for the router, which adds `_rsc` to the URL.
    await page.goBack();
    await expect(page).toHaveURL(/\/account\/sign-in\?next=%2Faccount(&_rsc=[\w-]+)?$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(page.getByText(customer.email)).toHaveCount(0);

    // The session is gone: the account sends the visitor to sign in again.
    await page.goto("/account");
    await expect(page).toHaveURL(/\/account\/sign-in\?next=%2Faccount$/);
  });

  test("signing in refuses a wrong password, then returns to the page asked for", async ({ page, context }) => {
    const customer = newCustomer("signin");
    await signUp(page, customer);
    await context.clearCookies();

    const main = await openPage(page, `/account/sign-in?next=${encodeURIComponent("/account/orders")}`);
    const email = main.getByRole("textbox", { name: "Email", exact: true });
    const password = main.getByLabel("Password", { exact: true });
    const submit = main.getByRole("button", { name: "Sign in", exact: true });

    await email.fill(customer.email);
    await password.fill(`${customer.password}-wrong`);
    await submit.click();
    await expect(main.getByRole("alert")).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(page).toHaveURL(/\/account\/sign-in/);
    await expect(email).toHaveValue(customer.email);

    await password.fill(customer.password);
    await submit.click();
    await expect(page).toHaveURL(/\/account\/orders$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    const orders = page.getByRole("main");
    await expect(orders.getByRole("heading", { level: 1, name: /^Orders\b/ })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });
    await expect(orders.getByRole("navigation", { name: "Account" }).getByRole("link", { name: /Orders/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("the account sends a signed-out visitor to sign in", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/account\/sign-in\?next=%2Faccount$/);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(main.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  });

  test("an address is added to the address book", async ({ page }) => {
    const customer = newCustomer("address");
    await signUp(page, customer);

    const main = page.getByRole("main");
    await main.getByRole("navigation", { name: "Account" }).getByRole("link", { name: /Addresses/ }).click();
    await expect(page).toHaveURL(/\/account\/addresses$/);
    const add = main.getByRole("button", { name: "Add an address" });
    await expect(add).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await add.click();

    const dialog = page.getByRole("dialog", { name: "Add an address" });
    await expect(dialog).toBeVisible();
    // The new address starts from the customer's name.
    await expect(dialog.getByRole("textbox", { name: "First name", exact: true })).toHaveValue(customer.firstName);
    await dialog.getByRole("textbox", { name: /^Label\b/ }).fill("Studio");
    await dialog.getByRole("textbox", { name: "Street address", exact: true }).fill("12 Harbour Road");
    await dialog.getByRole("textbox", { name: "Postal code", exact: true }).fill("10001");
    await dialog.getByRole("textbox", { name: "City", exact: true }).fill("New York");
    await dialog.getByRole("combobox", { name: "State" }).selectOption({ label: "New York" });
    await dialog.getByRole("button", { name: "Save address" }).click();

    await expect(dialog).toBeHidden({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(main.getByRole("heading", { name: /Studio/ })).toBeVisible();
    await expect(main).toContainText("12 Harbour Road");
    await expect(main.getByRole("heading", { level: 1 })).toHaveAccessibleName(/\b0*1 saved\b/);
  });
});
