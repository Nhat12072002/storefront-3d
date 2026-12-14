import type { Browser, Page, TestInfo } from "@playwright/test";

import { expect, FIRST_VISIT_TIMEOUT_MS, openPage, pickSwatch, placeGuestOrder, type PlacedOrder, PRODUCTS, test, uniqueEmail } from "./fixtures";
import {
  ADMIN_SECTION_HREFS,
  adminNavHrefs,
  type AdminSectionName,
  ensureStaffSession,
  newStaffContext,
  openAdminOrder,
  openAdminUser,
  sectionHrefs,
  type StaffLogin,
  staffLogin,
  type StaffRoleKey,
  staffStatePath,
} from "./support/staff-logins";

/**
 * What each preset role sees in the admin (spec 7.5): its navigation lists exactly its sections, the
 * pages beyond its permissions answer 404 when typed in, and a control it may not use is gone or
 * locked. Each role signs in with its seeded account (support/staff-logins.ts says which, and skips
 * the role without one). Records are found through the admin as staff find them, never by id.
 */

/** The sections every role that runs the shop sees: all but Users, Roles and Audit log. */
const SHOP_SECTIONS: readonly AdminSectionName[] = [
  "overview",
  "orders",
  "products",
  "categories",
  "coupons",
  "customers",
  "reviews",
  "messages",
  "newsletter",
  "settings",
];
const ALL_SECTIONS = Object.keys(ADMIN_SECTION_HREFS) as AdminSectionName[];

interface RoleExpectations {
  sections: readonly AdminSectionName[];
  /** Pages the role may not open: typed in, each answers 404 as if it did not exist. */
  notFound: readonly string[];
}

const EXPECTED: Readonly<Record<StaffRoleKey, RoleExpectations>> = {
  owner: { sections: ALL_SECTIONS, notFound: [] },
  admin: { sections: ALL_SECTIONS, notFound: [] },
  manager: { sections: SHOP_SECTIONS, notFound: ["/admin/users", "/admin/newsletter/export"] },
  catalog: { sections: ["overview", "products", "categories"], notFound: ["/admin/orders"] },
  warehouse: { sections: ["overview", "orders", "products"], notFound: ["/admin/coupons"] },
  support: {
    sections: ["overview", "orders", "customers", "reviews", "messages", "newsletter"],
    notFound: ["/admin/products"],
  },
  viewer: { sections: SHOP_SECTIONS, notFound: ["/admin/coupons/new"] },
};

/** A guest checkout takes a while: the order roles look at is placed once, by the first that needs it. */
const ORDER_TIMEOUT_MS = 120_000;
let sharedOrder: PlacedOrder | null = null;

/** A paid, unpacked order from the store, for the roles that work on orders. Only looked at, never moved. */
async function paidOrder(browser: Browser, testInfo: TestInfo): Promise<PlacedOrder> {
  if (sharedOrder) return sharedOrder;
  const context = await newStaffContext(browser, testInfo);
  try {
    sharedOrder = await placeGuestOrder(await context.newPage(), PRODUCTS.calderCan);
  } finally {
    await context.close();
  }
  return sharedOrder;
}

/** Opens Calder Can's product sheet from the products list, as staff find it. */
async function openCalderCan(page: Page): Promise<void> {
  const list = await openPage(page, `/admin/products?q=${encodeURIComponent(PRODUCTS.calderCan.name)}`);
  await list.getByRole("rowheader").getByRole("link", { name: new RegExp(PRODUCTS.calderCan.name) }).first().click();
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: PRODUCTS.calderCan.name })).toBeVisible({
    timeout: FIRST_VISIT_TIMEOUT_MS,
  });
}

/**
 * A describe block signed in as `role`, with the navigation and 404 test every role shares; `controls`
 * adds the role's own tests. Skipped, with the variables to set, when the role has no account.
 */
function describeRole(role: StaffRoleKey, controls: (login: StaffLogin) => void): void {
  const login = staffLogin(role);
  const expected = EXPECTED[role];
  test.describe(`as ${login.roleName}`, () => {
    test.skip(login.missing !== null, login.missing ?? "");
    test.use({ storageState: staffStatePath(role) });

    test.beforeAll(async ({ browser }, testInfo) => {
      await ensureStaffSession(browser, testInfo, login);
    });

    test("the navigation shows exactly its sections, and the pages beyond them answer 404", async ({ page }) => {
      await openPage(page, "/admin");
      expect(await adminNavHrefs(page)).toEqual(sectionHrefs(expected.sections));
      for (const path of expected.notFound) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(404);
      }
    });

    controls(login);
  });
}

test.describe("admin access by role", () => {
  describeRole("owner", (login) => {
    test("an Owner cannot change, disable or delete their own account from its sheet", async ({ page }) => {
      const sheet = await openAdminUser(page, login.email);
      // The rules block every change to one's own account here: the buttons stay, disabled, with the reason.
      for (const action of ["Change role", "Disable sign-in", "Delete account"]) {
        await expect(sheet.getByRole("button", { name: action, exact: true }), action).toBeDisabled();
      }
    });
  });

  describeRole("admin", () => {
    test("an Admin cannot touch the Owner's account", async ({ page }) => {
      const owner = staffLogin("owner");
      test.skip(!owner.email, "The Owner's address comes from SEED_ADMIN_EMAIL (or E2E_ADMIN_EMAIL).");
      const sheet = await openAdminUser(page, owner.email);
      for (const action of ["Change role", "Disable sign-in", "Reset password", "Delete account"]) {
        await expect(sheet.getByRole("button", { name: action, exact: true }), action).toBeDisabled();
      }
    });

    test("an Admin cannot hand out the Owner or the Admin role to a new account", async ({ page }) => {
      const form = await openPage(page, "/admin/users/new");
      await pickSwatch(form.getByRole("radio", { name: /^Staff account/ }));
      const role = form.getByRole("combobox", { name: /^Role\b/ });
      // Owner is only an Owner's to give, and Admin is not below an Admin's access.
      await expect(role.locator("option").filter({ hasText: /^Owner\b/ })).toBeDisabled();
      await expect(role.locator("option").filter({ hasText: /^Admin\b/ })).toBeDisabled();
      await expect(role.locator("option").filter({ hasText: /^Support$/ })).toBeEnabled();
    });
  });

  describeRole("manager", () => {
    test("a Manager moves orders on but cannot refund them", async ({ page, browser }, testInfo) => {
      test.setTimeout(ORDER_TIMEOUT_MS);
      const { orderNumber } = await paidOrder(browser, testInfo);
      const sheet = await openAdminOrder(page, orderNumber);
      await expect(sheet.getByRole("button", { name: "Start packing", exact: true })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Refund order", exact: true })).toHaveCount(0);
    });

    test("a Manager sees the appearance settings but cannot save them", async ({ page }) => {
      const main = await openPage(page, "/admin/settings/appearance");
      await expect(main.getByRole("note").first()).toBeVisible();
      await expect(main.getByRole("button", { name: "Save appearance" })).toHaveCount(0);
    });
  });

  describeRole("catalog", () => {
    test("a Catalog editor writes product pages, but prices, stock, status and archiving are locked", async ({ page }) => {
      const list = await openPage(page, "/admin/products");
      await expect(list.getByRole("rowheader").first()).toBeVisible();
      await expect(list.getByRole("link", { name: "New product" })).toHaveCount(0);

      await openCalderCan(page);
      const form = page.getByRole("form", { name: `Product sheet of ${PRODUCTS.calderCan.name}` });
      await expect(form).toBeVisible();
      await expect(form.getByRole("textbox", { name: /^Price\b/ }).first()).not.toBeEditable();
      await expect(form.getByRole("textbox", { name: /^On the shelf/ }).first()).not.toBeEditable();
      await expect(form.getByRole("radio", { name: /^Draft/ })).toBeDisabled();
      await expect(page.getByRole("main").getByRole("button", { name: "Archive", exact: true })).toHaveCount(0);
    });
  });

  describeRole("warehouse", () => {
    test("Warehouse packs orders but cannot cancel or refund them", async ({ page, browser }, testInfo) => {
      test.setTimeout(ORDER_TIMEOUT_MS);
      const { orderNumber } = await paidOrder(browser, testInfo);
      const sheet = await openAdminOrder(page, orderNumber);
      await expect(sheet.getByRole("button", { name: "Start packing", exact: true })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Cancel order", exact: true })).toHaveCount(0);
      await expect(sheet.getByRole("button", { name: "Refund order", exact: true })).toHaveCount(0);
    });

    test("Warehouse counts stock on a product sheet it cannot otherwise edit", async ({ page }) => {
      await openCalderCan(page);
      const main = page.getByRole("main");
      const stock = main.getByRole("form", { name: `Stock of ${PRODUCTS.calderCan.name}` });
      await expect(stock).toBeVisible();
      await expect(stock.getByRole("textbox", { name: /^On the shelf/ }).first()).toBeEditable();
      await expect(stock.getByRole("button", { name: "Save stock" })).toBeVisible();
      await expect(main.getByRole("button", { name: "Save product" })).toHaveCount(0);
    });
  });

  describeRole("support", () => {
    test("Support notes an order but cannot move it", async ({ page, browser }, testInfo) => {
      test.setTimeout(ORDER_TIMEOUT_MS);
      const { orderNumber } = await paidOrder(browser, testInfo);
      const sheet = await openAdminOrder(page, orderNumber);
      await expect(sheet.getByRole("textbox", { name: /^Internal note/ })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Add note", exact: true })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Start packing", exact: true })).toHaveCount(0);
    });

    test("on a phone, the admin menu lists the same sections @mobile", async ({ page }) => {
      await openPage(page, "/admin");
      await page.getByRole("button", { name: "Open the admin menu" }).click();
      const menu = page.getByRole("dialog", { name: "Admin menu" });
      await expect(menu).toBeVisible();
      expect(await adminNavHrefs(menu)).toEqual(sectionHrefs(EXPECTED.support.sections));
    });
  });

  describeRole("viewer", () => {
    test("a Viewer opens a coupon read-only", async ({ page }) => {
      const list = await openPage(page, "/admin/coupons");
      await list.getByRole("rowheader").first().getByRole("link").click();
      const sheet = page.getByRole("main");
      await expect(sheet.getByRole("note").first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(sheet.getByRole("button", { name: "Save coupon" })).toHaveCount(0);
      await expect(sheet.getByRole("button", { name: "Disable", exact: true })).toHaveCount(0);
      await expect(sheet.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
    });

    test("a message a Viewer reads stays new for the team", async ({ page, browser }, testInfo) => {
      test.setTimeout(ORDER_TIMEOUT_MS);
      const sender = { name: "E2E Viewer check", email: uniqueEmail("viewer-read") };
      const visitorContext = await newStaffContext(browser, testInfo);
      try {
        const visitor = await openPage(await visitorContext.newPage(), "/contact");
        await visitor.getByRole("textbox", { name: "Name", exact: true }).fill(sender.name);
        await visitor.getByRole("textbox", { name: "Email", exact: true }).fill(sender.email);
        await visitor.getByText("Product advice", { exact: true }).click();
        await visitor.getByRole("textbox", { name: "Message", exact: true }).fill("Sent by the end-to-end suite for the Viewer.");
        await visitor.getByRole("button", { name: /send the message/i }).click();
        await expect(visitor.getByRole("status").filter({ hasText: /\S/ })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      } finally {
        await visitorContext.close();
      }

      const inbox = await openPage(page, `/admin/messages?q=${encodeURIComponent(sender.email)}`);
      await inbox.getByRole("rowheader").first().getByRole("link").click();
      await expect(page.getByRole("main").getByRole("heading", { level: 1, name: sender.name })).toBeVisible({
        timeout: FIRST_VISIT_TIMEOUT_MS,
      });

      // Opening a message marks it read only for a role that may manage messages.
      const stillNew = await openPage(page, `/admin/messages?q=${encodeURIComponent(sender.email)}&status=NEW`);
      await expect(stillNew.getByRole("rowheader")).toHaveCount(1);
    });
  });
});
