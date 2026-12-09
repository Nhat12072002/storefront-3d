import { randomBytes, randomInt } from "node:crypto";

import { expect, test as base, type Locator, type Page } from "@playwright/test";

/**
 * Shared fixtures and helpers of the end-to-end suite.
 *
 * Every test gets its own client address: the app keeps its rate limits in memory per address and
 * reads it from `x-forwarded-for`, so repeated runs (and anyone else probing the same dev server) never
 * share a budget. Elements are found by role, label and visible name, the way a visitor finds them.
 */

/** A first visit to a route makes the dev server compile it: allow for that, but not forever. */
export const FIRST_VISIT_TIMEOUT_MS = 30_000;

/** A private-range address, different for every test. */
function randomClientAddress(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

interface SuiteFixtures {
  /** Uncaught exceptions of the page, collected from the moment it opens. */
  pageErrors: Error[];
}

export const test = base.extend<SuiteFixtures>({
  context: async ({ context }, provide) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": randomClientAddress() });
    await provide(context);
  },
  pageErrors: async ({ page }, provide) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await provide(errors);
  },
});

export { expect };

/** Products the suite shops for (seeded catalogue). */
export const PRODUCTS = {
  /** The flagship: four colours, two finishes, a 3D model. */
  sottoOne: { slug: "sotto-one", name: "Sotto One", category: "Headphones", categorySlug: "headphones" },
  /** One option per colour, so it adds to the cart straight away; above the free-shipping line. */
  calderCan: { slug: "calder-can", name: "Calder Can" },
} as const;

export interface ProductRef {
  slug: string;
  name: string;
}

/** Opens `path` and waits for the page's main heading. Returns the main landmark. */
export async function openPage(page: Page, path: string): Promise<Locator> {
  await page.goto(path);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  return main;
}

/** The top of a product page (gallery and buying column), named after the product. */
export function productTop(page: Page, product: ProductRef): Locator {
  return page.getByRole("main").getByRole("region", { name: product.name, exact: true });
}

/** Opens a product page and returns its top region once the product heading is shown. */
export async function openProduct(page: Page, product: ProductRef): Promise<Locator> {
  await page.goto(`/products/${product.slug}`);
  const top = productTop(page, product);
  await expect(top.getByRole("heading", { level: 1, name: product.name })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  return top;
}

/**
 * Picks a colour the way a shopper does, by clicking its swatch. The radio is visually hidden inside
 * the swatch's <label>, so the swatch receives the click and the label checks the radio.
 */
export async function pickSwatch(radio: Locator): Promise<void> {
  await radio.locator("xpath=ancestor::label[1]").click();
  await expect(radio).toBeChecked();
}

/** The cart drawer ("Cart", "Cart 1 item", …). */
export function cartDrawer(page: Page): Locator {
  return page.getByRole("dialog", { name: /^Cart\b/ });
}

/** Adds the product's default variant from its page and returns the cart drawer that opens. */
export async function addToCartFromProductPage(page: Page, product: ProductRef): Promise<Locator> {
  const top = await openProduct(page, product);
  await top.getByRole("button", { name: /^Add to cart/ }).click();
  const drawer = cartDrawer(page);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: product.name, exact: true })).toBeVisible();
  return drawer;
}

/** The first amount of money in a text ("$1,234.50" → 123450 cents), or null. */
export function centsIn(text: string): number | null {
  const match = /\$\s?([\d,]+(?:\.\d{2})?)/.exec(text);
  if (!match) return null;
  return Math.round(Number(match[1].replace(/,/g, "")) * 100);
}

/** Cents as the store prints them: "$358", "$17.90", "$1,899". */
export function formatUsd(cents: number): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** An address nobody owns, unique to this run. */
export function uniqueEmail(tag: string): string {
  return `e2e-${tag}-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}@example.com`;
}

/** A throwaway password for a throwaway account. Never logged. */
export function throwawayPassword(): string {
  return `${randomBytes(12).toString("base64url")}-e2e`;
}

export interface Customer {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export function newCustomer(tag: string): Customer {
  return { firstName: "Test", lastName: `Runner ${tag}`, email: uniqueEmail(tag), password: throwawayPassword() };
}

/** Creates the account through the sign-up page and waits for the account overview. */
export async function signUp(page: Page, customer: Customer): Promise<void> {
  const main = await openPage(page, "/account/sign-up");
  await main.getByRole("textbox", { name: "First name", exact: true }).fill(customer.firstName);
  await main.getByRole("textbox", { name: "Last name", exact: true }).fill(customer.lastName);
  await main.getByRole("textbox", { name: "Email", exact: true }).fill(customer.email);
  await main.getByLabel("Password", { exact: true }).fill(customer.password);
  await main.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
  await expect(
    page.getByRole("main").getByRole("heading", { level: 1, name: new RegExp(`\\b${customer.firstName}\\b`) }),
  ).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
}
