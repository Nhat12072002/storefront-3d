import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

import type { Browser, BrowserContext, Locator, Page, TestInfo } from "@playwright/test";

import { escapeRegExp, expect, FIRST_VISIT_TIMEOUT_MS, openPage, randomClientAddress } from "../fixtures";

/**
 * The staff accounts the access specs sign in with, one per preset role.
 *
 * - The Owner is the seeded administrator: E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD, else
 *   SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (as admin.spec.ts reads them).
 * - Every other preset: E2E_STAFF_<ROLE>_EMAIL and E2E_STAFF_<ROLE>_PASSWORD, else the rules the seed
 *   creates them by (prisma/seed-data/support/logins.ts): SEED_STAFF_<ROLE>_EMAIL, else the preset's
 *   local part at the domain of SEED_ADMIN_EMAIL (staff-admin@, manager@, catalog@, warehouse@,
 *   support@, viewer@); SEED_STAFF_<ROLE>_PASSWORD, else SEED_STAFF_PASSWORD. ROLE is ADMIN, MANAGER,
 *   CATALOG, WAREHOUSE, SUPPORT or VIEWER. `npm run db:seed:staff` (or a reseed) makes the accounts.
 *
 * The variables are read from .env when the shell has not set the administrator's, as admin.spec.ts
 * does. A role without an address or a password skips its tests, naming what to set.
 *
 * Sign-in allows 8 attempts per address every 15 minutes, so each role signs in once per run: its
 * session is kept in tests/e2e/.auth/<role>.json (git-ignored) and reused by every spec that needs it,
 * after a check that it still opens the admin (a reseeded database ends every stored session).
 */
if (!process.env.E2E_ADMIN_EMAIL && !process.env.SEED_ADMIN_EMAIL && existsSync(".env")) process.loadEnvFile(".env");

export type StaffRoleKey = "owner" | "admin" | "manager" | "catalog" | "warehouse" | "support" | "viewer";

/** Each preset below Owner: the <ROLE> of its variables, the seed's default local part, and its name. */
const PRESETS: Readonly<Record<Exclude<StaffRoleKey, "owner">, { variable: string; localPart: string; name: string }>> = {
  admin: { variable: "ADMIN", localPart: "staff-admin", name: "Admin" },
  manager: { variable: "MANAGER", localPart: "manager", name: "Manager" },
  catalog: { variable: "CATALOG", localPart: "catalog", name: "Catalog editor" },
  warehouse: { variable: "WAREHOUSE", localPart: "warehouse", name: "Warehouse" },
  support: { variable: "SUPPORT", localPart: "support", name: "Support" },
  viewer: { variable: "VIEWER", localPart: "viewer", name: "Viewer" },
};

export interface StaffLogin {
  role: StaffRoleKey;
  /** The preset's name, as the roles list and the account sheet print it. */
  roleName: string;
  email: string;
  password: string;
  /** Why the role cannot sign in (the variables to set), or null when it can. */
  missing: string | null;
}

/** A variable's value, or null when it is unset or blank. Passwords are used as typed. */
function readVariable(name: string): string | null {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? null : value;
}

function firstOf(...names: string[]): string | null {
  for (const name of names) {
    const value = readVariable(name);
    if (value !== null) return value;
  }
  return null;
}

function domainOf(email: string | null): string | null {
  if (!email || !email.includes("@")) return null;
  return email.slice(email.lastIndexOf("@") + 1);
}

/** The address and password a role signs in with, or why it has none. Never logs the password. */
export function staffLogin(role: StaffRoleKey): StaffLogin {
  const ownerEmail = firstOf("E2E_ADMIN_EMAIL", "SEED_ADMIN_EMAIL");
  if (role === "owner") {
    const password = firstOf("E2E_ADMIN_PASSWORD", "SEED_ADMIN_PASSWORD");
    return {
      role,
      roleName: "Owner",
      email: ownerEmail ?? "",
      password: password ?? "",
      missing: ownerEmail && password ? null : "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (or E2E_ADMIN_*).",
    };
  }
  const { variable, localPart, name } = PRESETS[role];
  const domain = domainOf(ownerEmail);
  const email = firstOf(`E2E_STAFF_${variable}_EMAIL`, `SEED_STAFF_${variable}_EMAIL`) ?? (domain ? `${localPart}@${domain}` : null);
  const password = firstOf(`E2E_STAFF_${variable}_PASSWORD`, `SEED_STAFF_${variable}_PASSWORD`, "SEED_STAFF_PASSWORD");
  const missing =
    email && password
      ? null
      : `No ${name} account: set E2E_STAFF_${variable}_EMAIL and E2E_STAFF_${variable}_PASSWORD, or seed it ` +
        `(npm run db:seed:staff) and set SEED_STAFF_PASSWORD or SEED_STAFF_${variable}_PASSWORD, with SEED_ADMIN_EMAIL ` +
        `or SEED_STAFF_${variable}_EMAIL for its address.`;
  return { role, roleName: name, email: email ?? "", password: password ?? "", missing };
}

/** Where the role's session is kept between specs of one run. */
export function staffStatePath(role: StaffRoleKey): string {
  return path.join("tests", "e2e", ".auth", `${role}.json`);
}

/** A context of its own (address, no cookies unless `storageState` brings them), like the suite's. */
export async function newStaffContext(
  browser: Browser,
  testInfo: TestInfo,
  storageState: string | { cookies: []; origins: [] } = { cookies: [], origins: [] },
): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    storageState,
    extraHTTPHeaders: { "x-forwarded-for": randomClientAddress() },
  });
}

/** Signs in through the sign-in page, on its way to `next`. Does not wait for where it lands. */
export async function signIn(page: Page, login: Pick<StaffLogin, "email" | "password">, next = "/admin"): Promise<void> {
  const main = await openPage(page, `/account/sign-in?next=${encodeURIComponent(next)}`);
  await main.getByRole("textbox", { name: "Email", exact: true }).fill(login.email);
  await main.getByLabel("Password", { exact: true }).fill(login.password);
  await main.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Whether the stored session still opens the admin (the proxy sends a dead one to sign in). */
async function isStoredSessionLive(browser: Browser, testInfo: TestInfo, statePath: string): Promise<boolean> {
  const context = await newStaffContext(browser, testInfo, statePath);
  try {
    const page = await context.newPage();
    await page.goto("/admin");
    return new URL(page.url()).pathname === "/admin";
  } finally {
    await context.close();
  }
}

/**
 * The role's signed-in session, as a storage state file for `test.use({ storageState })`: the one an
 * earlier spec of the run stored, while it still opens the admin, or a new sign-in. Call it in a
 * beforeAll of a describe that skips itself on `login.missing`.
 */
export async function ensureStaffSession(browser: Browser, testInfo: TestInfo, login: StaffLogin): Promise<string> {
  const statePath = staffStatePath(login.role);
  if (existsSync(statePath) && (await isStoredSessionLive(browser, testInfo, statePath))) return statePath;

  mkdirSync(path.dirname(statePath), { recursive: true });
  const context = await newStaffContext(browser, testInfo);
  try {
    const page = await context.newPage();
    await signIn(page, login);
    await expect(page).toHaveURL(/\/admin$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    await context.storageState({ path: statePath });
  } finally {
    await context.close();
  }
  return statePath;
}

/**
 * The admin's section links in navigation order: the hrefs the visible navigation lists. `scope` is
 * the page (the sidebar from lg up) or the open admin menu (the drawer below lg).
 */
export async function adminNavHrefs(scope: Page | Locator): Promise<string[]> {
  const nav = scope.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link").first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  return nav.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
}

/** Opens an order's sheet from the orders list, found by its number. Returns the main landmark. */
export async function openAdminOrder(page: Page, orderNumber: string): Promise<Locator> {
  const list = await openPage(page, `/admin/orders?q=${encodeURIComponent(orderNumber)}`);
  await list.getByRole("link", { name: orderNumber, exact: true }).click();
  const sheet = page.getByRole("main");
  await expect(sheet.getByRole("heading", { level: 1, name: `Order ${orderNumber}` })).toBeVisible({
    timeout: FIRST_VISIT_TIMEOUT_MS,
  });
  return sheet;
}

/** Opens an account's sheet from the users list, found by its address. Returns the main landmark. */
export async function openAdminUser(page: Page, email: string): Promise<Locator> {
  const list = await openPage(page, `/admin/users?q=${encodeURIComponent(email)}`);
  // The whole address, not a part of one: "admin@…" must not also match "staff-admin@…".
  const name = new RegExp(`(?:^|\\s)${escapeRegExp(email)}(?:\\s|$)`, "i");
  const row = list.getByRole("rowheader").getByRole("link", { name });
  await row.click();
  await expect(page).toHaveURL(/\/admin\/users\/(?!new\b)[^/?#]+$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
  const sheet = page.getByRole("main");
  await expect(sheet.getByRole("heading", { level: 1 })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  return sheet;
}

/** Every section of the admin, in navigation order (src/components/admin/shell/admin-sections.ts). */
export const ADMIN_SECTION_HREFS = {
  overview: "/admin",
  orders: "/admin/orders",
  products: "/admin/products",
  categories: "/admin/categories",
  coupons: "/admin/coupons",
  customers: "/admin/customers",
  reviews: "/admin/reviews",
  messages: "/admin/messages",
  newsletter: "/admin/newsletter",
  settings: "/admin/settings",
  users: "/admin/users",
  roles: "/admin/roles",
  audit: "/admin/audit",
} as const;

export type AdminSectionName = keyof typeof ADMIN_SECTION_HREFS;

/** The hrefs of `sections`, in navigation order whatever order they are given in. */
export function sectionHrefs(sections: readonly AdminSectionName[]): string[] {
  return (Object.keys(ADMIN_SECTION_HREFS) as AdminSectionName[])
    .filter((section) => sections.includes(section))
    .map((section) => ADMIN_SECTION_HREFS[section]);
}
