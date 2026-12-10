import { randomInt } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

import type { Browser, BrowserContext, TestInfo } from "@playwright/test";

import {
  addToCartFromProductPage,
  expect,
  FIRST_VISIT_TIMEOUT_MS,
  newCustomer,
  openPage,
  pickSwatch,
  placeGuestOrder,
  PRODUCTS,
  randomClientAddress,
  signUp,
  test,
} from "./fixtures";

/**
 * The admin, end to end.
 *
 * The signed-in tests use the seeded administrator. Its address and password come from
 * E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD, or else from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD,
 * which are read from .env when the shell has not set them. Without them those tests are skipped.
 * Sign-in is rate limited per address, so the file signs in once and shares the session through
 * tests/e2e/.auth, which git ignores.
 */
if (!process.env.E2E_ADMIN_EMAIL && !process.env.SEED_ADMIN_EMAIL && existsSync(".env")) process.loadEnvFile(".env");

const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? "",
  password: process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? "",
};
const ADMIN_STATE = path.join("tests", "e2e", ".auth", "admin.json");

/** The navigation's sections, in the order the smoke test walks them (ending where it starts). */
const SECTIONS = ["Orders", "Products", "Categories", "Coupons", "Customers", "Reviews", "Messages", "Newsletter", "Settings", "Overview"];

/** The parcel's routine steps after shipping, one press each. */
const DELIVERY_STEPS = ["Mark in transit", "Mark out for delivery", "Mark as delivered"];

/** A link or heading whose name starts with `label` (a badge count may follow it). */
function startsWith(label: string): RegExp {
  return new RegExp(`^${label}\\b`);
}

/**
 * A second visitor in the same test: signed out, with an address of its own like the suite's
 * contexts. The empty storage state matters, because the runner would otherwise hand a context made
 * here the describe block's admin session.
 */
async function newShopperContext(browser: Browser, testInfo: TestInfo): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { "x-forwarded-for": randomClientAddress() },
  });
}

test.describe("admin access", () => {
  test("visitors are sent to sign in, and customers never see the admin", async ({ page }) => {
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/account\/sign-in\?next=%2Fadmin%2Forders$/);

    await signUp(page, newCustomer("admin-gate"));
    await expect(page.getByRole("banner").getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);

    const response = await page.goto("/admin/orders");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This page is not on the shelf." })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });
    await expect(page).toHaveTitle(/Page not found/);
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
  });
});

test.describe("admin", () => {
  test.skip(!ADMIN.email || !ADMIN.password, "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (or E2E_ADMIN_*).");
  test.use({ storageState: ADMIN_STATE });

  test.beforeAll(async ({ browser }, testInfo) => {
    mkdirSync(path.dirname(ADMIN_STATE), { recursive: true });
    const context = await newShopperContext(browser, testInfo);
    const page = await context.newPage();
    const main = await openPage(page, `/account/sign-in?next=${encodeURIComponent("/admin")}`);
    await main.getByRole("textbox", { name: "Email", exact: true }).fill(ADMIN.email);
    await main.getByLabel("Password", { exact: true }).fill(ADMIN.password);
    await main.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    await context.storageState({ path: ADMIN_STATE });
    await context.close();
  });

  test("the store links an administrator to the admin, and every section opens", async ({ page, pageErrors }) => {
    test.setTimeout(120_000);
    await openPage(page, "/");
    await page.getByRole("banner").getByRole("link", { name: "Admin", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });

    const nav = page.getByRole("navigation", { name: "Admin" });
    for (const section of SECTIONS) {
      await nav.getByRole("link", { name: startsWith(section) }).click();
      await expect(page.getByRole("main").getByRole("heading", { level: 1, name: section })).toBeVisible({
        timeout: FIRST_VISIT_TIMEOUT_MS,
      });
      await expect(nav.getByRole("link", { name: startsWith(section) })).toHaveAttribute("aria-current", "page");
    }
    expect(pageErrors).toEqual([]);
  });

  test("on a phone, the menu's Admin link opens an admin that answers @mobile", async ({ page }) => {
    await openPage(page, "/");
    await page.getByRole("banner").getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await menu.getByRole("link", { name: "Admin", exact: true }).click();
    await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Overview" })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });

    // The store's menu must not stay open over the admin, or the whole page would be inert.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("main").getByRole("combobox", { name: "Period" }).selectOption("7");
    await expect(page).toHaveURL(/[?&]period=7\b/, { timeout: FIRST_VISIT_TIMEOUT_MS });
  });

  test("an order placed in the store is packed, shipped and delivered from the admin", async ({ page, browser }, testInfo) => {
    // A guest checkout and seven steps, each a Server Action round trip.
    test.setTimeout(180_000);
    const shopperContext = await newShopperContext(browser, testInfo);
    const shopper = await shopperContext.newPage();
    const { orderNumber, email } = await placeGuestOrder(shopper, PRODUCTS.calderCan);

    const list = await openPage(page, `/admin/orders?q=${orderNumber}`);
    await list.getByRole("link", { name: orderNumber, exact: true }).click();
    const sheet = page.getByRole("main");
    await expect(sheet.getByRole("heading", { level: 1, name: `Order ${orderNumber}` })).toBeVisible({
      timeout: FIRST_VISIT_TIMEOUT_MS,
    });

    for (const step of ["Start packing", "Mark as packed"]) {
      await sheet.getByRole("button", { name: step, exact: true }).click();
      await expect(sheet.getByRole("button", { name: step, exact: true })).toHaveCount(0, { timeout: FIRST_VISIT_TIMEOUT_MS });
    }

    await test.step("ship it with a carrier and a tracking number", async () => {
      await sheet.getByRole("button", { name: "Ship order", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: `Ship ${orderNumber}` });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Mark as shipped" }).click();
      const carrier = dialog.getByRole("textbox", { name: startsWith("Carrier") });
      await expect(carrier).toHaveAttribute("aria-invalid", "true");
      await expect(carrier).toBeFocused();

      await carrier.fill("DHL Express");
      await dialog.getByRole("textbox", { name: startsWith("Tracking number") }).fill(`E2E${randomInt(100_000, 999_999)}`);
      await dialog.getByRole("button", { name: "Mark as shipped" }).click();
      await expect(dialog).toBeHidden({ timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    for (const step of DELIVERY_STEPS) {
      await sheet.getByRole("button", { name: step, exact: true }).click();
      await expect(sheet.getByRole("button", { name: step, exact: true })).toHaveCount(0, { timeout: FIRST_VISIT_TIMEOUT_MS });
    }

    await test.step("the shopper's tracking page shows the parcel delivered", async () => {
      const tracker = await openPage(shopper, "/track-order");
      await tracker.getByRole("textbox", { name: "Order number", exact: true }).fill(orderNumber);
      await tracker.getByRole("textbox", { name: "Email", exact: true }).fill(email);
      await tracker.getByRole("button", { name: /find the order/i }).click();
      await expect(tracker.getByRole("heading", { name: /order found/i })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(tracker).toContainText(/delivered/i);
      await expect(tracker).toContainText("DHL Express");
    });
    await shopperContext.close();
  });

  test("a coupon made in the admin applies in the cart, and can be deleted while unused", async ({ page, browser }, testInfo) => {
    test.setTimeout(120_000);
    const code = `E2E${randomInt(100_000, 999_999)}`;

    await test.step("create a 15% coupon", async () => {
      const form = await openPage(page, "/admin/coupons/new");
      await form.getByRole("textbox", { name: startsWith("Code") }).fill(code.toLowerCase());
      await pickSwatch(form.getByRole("radio", { name: startsWith("Percentage") }));
      await form.getByRole("textbox", { name: startsWith("Percent off") }).fill("15");
      await expect(form.getByRole("switch", { name: "Shoppers can use it" })).toBeChecked();
      await form.getByRole("button", { name: "Create coupon" }).click();
      // The code is stored in capitals, and the new coupon's sheet opens.
      await expect(page.getByRole("main").getByRole("heading", { level: 1, name: code })).toBeVisible({
        timeout: FIRST_VISIT_TIMEOUT_MS,
      });
    });

    await test.step("a shopper applies it in the cart", async () => {
      const shopperContext = await newShopperContext(browser, testInfo);
      const shopper = await shopperContext.newPage();
      const drawer = await addToCartFromProductPage(shopper, PRODUCTS.calderCan);
      await drawer.getByRole("link", { name: "View cart" }).click();
      const summary = shopper.getByRole("main").getByRole("complementary", { name: /summary/i });
      await summary.getByRole("textbox", { name: /discount code/i }).fill(code);
      await summary.getByRole("button", { name: "Apply" }).click();
      await expect(summary).toContainText(`Discount (${code})`, { timeout: FIRST_VISIT_TIMEOUT_MS });
      await shopperContext.close();
    });

    await test.step("no order used it, so it can be deleted", async () => {
      const sheet = page.getByRole("main");
      await sheet.getByRole("button", { name: "Delete", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: `Delete ${code}?` });
      await dialog.getByRole("button", { name: "Delete coupon" }).click();
      await expect(page).toHaveURL(/\/admin\/coupons(\?.*)?$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
      await page.goto(`/admin/coupons?q=${code}`);
      await expect(page.getByRole("main").getByRole("link", { name: code, exact: true })).toHaveCount(0);
    });
  });
});
