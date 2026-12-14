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
  openProduct,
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
const SECTIONS = [
  "Orders",
  "Products",
  "Categories",
  "Coupons",
  "Customers",
  "Reviews",
  "Messages",
  "Newsletter",
  "Settings",
  "Users",
  "Roles",
  "Audit log",
  "Overview",
];

/** The parcel's routine steps after shipping, one press each. */
const DELIVERY_STEPS = ["Mark in transit", "Mark out for delivery", "Mark as delivered"];

/** Drawing a set in the browser: five stills of a new product, each a 3D scene that settles first. */
const RENDER_TIMEOUT_MS = 180_000;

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

  test("a new product's pictures are rendered on its sheet, and the store shows them", async ({ page, browser, pageErrors }, testInfo) => {
    test.setTimeout(360_000);
    const suffix = randomInt(100_000, 999_999);
    const name = `E2E Lantern ${suffix}`;
    const slug = `e2e-lantern-${suffix}`;
    const main = page.getByRole("main");
    let colourName = "";

    await test.step("create a draft drawn as a portable speaker with a pill shape", async () => {
      const form = await openPage(page, "/admin/products/new");
      await form.getByRole("textbox", { name: startsWith("Name") }).fill(name);
      await expect(form.getByRole("textbox", { name: startsWith("Slug") })).toHaveValue(slug);
      await form.getByRole("combobox", { name: startsWith("Brand") }).selectOption({ index: 1 });
      await form.getByRole("combobox", { name: startsWith("Category") }).selectOption({ index: 1 });
      await form.getByRole("textbox", { name: startsWith("Price") }).fill("189");
      const colour = form.getByRole("combobox", { name: startsWith("Colour") });
      await colour.selectOption({ index: 1 });
      colourName = (await colour.locator("option:checked").textContent()) ?? "";
      await form.getByRole("combobox", { name: startsWith("Family") }).selectOption({ label: "Portable speaker" });
      await form.getByRole("combobox", { name: "Shape", exact: true }).selectOption({ label: "Pill" });
      await expect(form.getByRole("switch", { name: "Strap" })).toBeChecked();
      await form.getByRole("button", { name: "Create draft" }).click();
      await expect(main.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    await test.step("fill what the store prints, and publish it", async () => {
      await main.getByRole("textbox", { name: startsWith("Tagline") }).fill("A pill of a speaker, for the shelf and the road.");
      await main.getByRole("textbox", { name: startsWith("Description") }).fill("Rendered in the admin by the end-to-end suite.");
      await main.getByRole("textbox", { name: startsWith("Materials") }).fill("Anodised aluminium, woven strap");
      await main.getByRole("textbox", { name: startsWith("Dimensions") }).fill("180 × 72 × 72 mm");
      await pickSwatch(main.getByRole("radio", { name: startsWith("Active") }));
      await main.getByRole("button", { name: "Save product" }).click();
      await expect(page.getByText(`${name} is saved and on sale in the store.`).first()).toBeVisible({
        timeout: FIRST_VISIT_TIMEOUT_MS,
      });
    });

    const pictures = main.getByRole("region", { name: /Pictures$/ });
    await test.step("render the pictures in the browser and save them", async () => {
      await expect(pictures.getByText("Not rendered", { exact: true }).first()).toBeVisible();
      const render = pictures.getByRole("button", { name: "Render pictures" });
      // Opening the sheet leaves the focus where it was: only a change of step moves it.
      await expect(render).not.toBeFocused();
      await render.click();
      await expect(pictures.getByRole("progressbar", { name: "Drawing" })).toBeVisible();
      await expect(pictures.getByRole("button", { name: "Stop rendering" })).toBeFocused();
      const save = pictures.getByRole("button", { name: "Save pictures" });
      await expect(save).toBeVisible({ timeout: RENDER_TIMEOUT_MS });
      await expect(save).toBeFocused();
      // The new stills replace the empty frames as they arrive: four views and the social card.
      await expect(pictures.locator("img")).toHaveCount(5);
      await save.click();
      await expect(page.getByText(`5 pictures of ${name} are saved. The store shows them now.`).first()).toBeVisible({
        timeout: FIRST_VISIT_TIMEOUT_MS,
      });
      await expect(pictures.getByText("Up to date", { exact: true })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    await test.step("a shopper sees them on the product page and in its shared card", async () => {
      const shopperContext = await newShopperContext(browser, testInfo);
      const shopper = await shopperContext.newPage();
      const top = await openProduct(shopper, { slug, name });
      const hero = top.getByRole("img", { name: `${name} in ${colourName}, front view` });
      await expect(hero).toBeVisible();
      await expect(hero).toHaveAttribute("src", /%2Fmedia%2Fproducts%2F/);
      await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);

      const card = await shopper.locator('meta[property="og:image"]').first().getAttribute("content");
      expect(card).toMatch(/\/media\/products\/[a-z0-9]+\/social\.[0-9a-f]{64}\.jpg$/);
      const response = await shopper.request.get(new URL(card ?? "").pathname);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toBe("image/jpeg");
      expect(response.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
      await shopperContext.close();
    });

    await test.step("archive it, so the rest of the suite sees the seeded catalogue", async () => {
      await main.getByRole("button", { name: "Archive", exact: true }).click();
      await page.getByRole("dialog", { name: `Archive ${name}?` }).getByRole("button", { name: "Archive product" }).click();
      await expect(main.getByText(/Archived/).first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    });
    expect(pageErrors).toEqual([]);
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
