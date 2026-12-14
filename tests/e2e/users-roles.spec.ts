import { expect, FIRST_VISIT_TIMEOUT_MS, openPage, pickSwatch, placeGuestOrder, PRODUCTS, test, throwawayPassword, uniqueEmail } from "./fixtures";
import {
  adminNavHrefs,
  ensureStaffSession,
  newStaffContext,
  openAdminOrder,
  sectionHrefs,
  signIn,
  staffLogin,
  staffStatePath,
} from "./support/staff-logins";

/**
 * Users and roles, end to end, as the Owner runs them (spec 7.5): a Support account is made with a
 * generated password, its holder must choose their own at the first sign-in, a copy of Support with
 * order fulfilment is given to them and opens the packing step on their next page load, and disabling
 * the account signs them out. The audit log records each change. Every run makes its own account and
 * role (a timestamp in their names), so runs never collide; nothing is deleted afterwards.
 */
const OWNER = staffLogin("owner");

/** Sections a Support account sees (src/domain/access/presets.ts). */
const SUPPORT_SECTIONS = sectionHrefs(["overview", "orders", "customers", "reviews", "messages", "newsletter"]);

/** A guest checkout, then seven steps of Server Actions on two signed-in sessions. */
const FLOW_TIMEOUT_MS = 300_000;

test.describe("users and roles", () => {
  test.skip(OWNER.missing !== null, OWNER.missing ?? "");
  test.use({ storageState: staffStatePath("owner") });

  test.beforeAll(async ({ browser }, testInfo) => {
    await ensureStaffSession(browser, testInfo, OWNER);
  });

  test("an Owner adds a Support account, widens its role with a copy, then disables it", async ({ page, browser }, testInfo) => {
    test.setTimeout(FLOW_TIMEOUT_MS);
    const stamp = Date.now().toString(36);
    const person = { firstName: "E2E", lastName: `Support ${stamp}`, email: uniqueEmail("staff") };
    const holderName = `${person.firstName} ${person.lastName}`;
    const roleName = `Support fulfil ${stamp}`;
    const main = page.getByRole("main");

    // The order Support looks at before and after its role gains fulfilment.
    const shopperContext = await newStaffContext(browser, testInfo);
    const { orderNumber } = await placeGuestOrder(await shopperContext.newPage(), PRODUCTS.calderCan);
    await shopperContext.close();

    const supportContext = await newStaffContext(browser, testInfo);
    const support = await supportContext.newPage();
    let firstPassword = "";
    let accountUrl = "";
    let roleUrl = "";

    await test.step("1. create a Support account with a generated password, shown once", async () => {
      const form = await openPage(page, "/admin/users/new");
      await form.getByRole("textbox", { name: /^First name/ }).fill(person.firstName);
      await form.getByRole("textbox", { name: /^Last name/ }).fill(person.lastName);
      await form.getByRole("textbox", { name: /^Email/ }).fill(person.email);
      await pickSwatch(form.getByRole("radio", { name: /^Staff account/ }));
      await form.getByRole("combobox", { name: /^Role\b/ }).selectOption({ label: "Support" });
      await form.getByLabel("Your password", { exact: true }).fill(OWNER.password);
      await form.getByRole("button", { name: "Create account" }).click();

      const dialog = page.getByRole("dialog", { name: "The account is created" });
      await expect(dialog).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      firstPassword = ((await dialog.getByLabel(`Password for ${holderName}`, { exact: true }).textContent()) ?? "").trim();
      expect(firstPassword.length).toBeGreaterThan(0);
      const done = dialog.getByRole("button", { name: "Done", exact: true });
      await expect(done).toBeDisabled();
      await dialog.getByRole("checkbox", { name: "I have stored it or handed it over" }).check();
      await done.click();

      await expect(page).toHaveURL(/\/admin\/users\/(?!new\b)[^/?#]+$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(main.getByRole("heading", { level: 1, name: holderName })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      accountUrl = new URL(page.url()).pathname;
      // Done forgets the secret: it is in no part of the page any more.
      expect(await page.content()).not.toContain(firstPassword);
    });

    await test.step("2. at the first sign-in, the holder lands on choosing a password, and the admin waits", async () => {
      await signIn(support, { email: person.email, password: firstPassword });
      await expect(support).toHaveURL(/\/account\/settings\?password=required/, { timeout: FIRST_VISIT_TIMEOUT_MS });
      await support.goto("/admin");
      await expect(support).toHaveURL(/\/account\/settings\?password=required/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    await test.step("3. with a password of their own, they open the admin as Support", async () => {
      const settings = support.getByRole("main");
      const current = settings.getByLabel("Current password", { exact: true });
      await current.fill(firstPassword);
      await settings.getByLabel("New password", { exact: true }).fill(throwawayPassword());
      await settings.getByRole("button", { name: "Change password" }).click();
      // The form empties its fields once the password is changed.
      await expect(current).toHaveValue("", { timeout: FIRST_VISIT_TIMEOUT_MS });

      await openPage(support, "/admin");
      await expect(support.getByRole("main").getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
      expect(await adminNavHrefs(support)).toEqual(SUPPORT_SECTIONS);

      // Support notes orders but does not move them: no packing step yet.
      const sheet = await openAdminOrder(support, orderNumber);
      await expect(sheet.getByRole("textbox", { name: /^Internal note/ })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Start packing", exact: true })).toHaveCount(0);
    });

    await test.step("4. duplicate Support, give the copy to the account, then let it fulfil orders", async () => {
      const roles = await openPage(page, "/admin/roles");
      await roles.getByRole("link", { name: "Duplicate Support", exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/roles\/new\?from=/, { timeout: FIRST_VISIT_TIMEOUT_MS });
      const name = main.getByRole("textbox", { name: /^Name\b/ });
      await expect(name).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await name.fill(roleName);
      await main.getByRole("button", { name: "Create role" }).click();
      await expect(main.getByRole("heading", { level: 1, name: roleName })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(page).toHaveURL(/\/admin\/roles\/(?!new\b)[^/?#]+$/);
      roleUrl = new URL(page.url()).pathname;

      await openPage(page, accountUrl);
      await main.getByRole("button", { name: "Change role", exact: true }).click();
      const change = page.getByRole("dialog", { name: `Change ${holderName}'s role` });
      await expect(change).toBeVisible();
      await change.getByRole("combobox", { name: /^Role\b/ }).selectOption({ label: roleName });
      // The copy grants what Support grants, so no password should be asked; give it if it is.
      const changePassword = change.getByLabel("Your password", { exact: true });
      if (await changePassword.isVisible()) await changePassword.fill(OWNER.password);
      await change.getByRole("button", { name: "Change role", exact: true }).click();
      await expect(change).toBeHidden({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(main.getByText(roleName).first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });

      await openPage(page, roleUrl);
      await main.getByRole("group", { name: "Edit permissions" }).getByRole("button", { name: "Detailed", exact: true }).click();
      await main.getByRole("checkbox", { name: /^Fulfil orders/ }).check();
      await main.getByRole("button", { name: "Save role", exact: true }).click();
      const review = page.getByRole("dialog", { name: `Review changes to ${roleName}` });
      await expect(review).toBeVisible();
      // Adding permissions asks for the Owner's own password.
      await review.getByLabel("Your password", { exact: true }).fill(OWNER.password);
      await review.getByRole("button", { name: "Save role", exact: true }).click();
      await expect(review).toBeHidden({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(main.getByRole("status").filter({ hasText: /saved/i }).first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    await test.step("5. on their next page load, the account can start packing", async () => {
      const sheet = await openAdminOrder(support, orderNumber);
      await expect(sheet.getByRole("button", { name: "Start packing", exact: true })).toBeVisible();
    });

    await test.step("6. disabling the account signs its holder out", async () => {
      await openPage(page, accountUrl);
      await main.getByRole("button", { name: "Disable sign-in", exact: true }).click();
      const disable = page.getByRole("dialog", { name: `Disable sign-in for ${holderName}?` });
      await expect(disable).toBeVisible();
      const disablePassword = disable.getByLabel("Your password", { exact: true });
      if (await disablePassword.isVisible()) await disablePassword.fill(OWNER.password);
      await disable.getByRole("button", { name: "Disable sign-in", exact: true }).click();
      await expect(disable).toBeHidden({ timeout: FIRST_VISIT_TIMEOUT_MS });
      await expect(main.getByRole("button", { name: "Enable sign-in", exact: true })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });

      await support.goto("/admin/orders");
      await expect(support).toHaveURL(/\/account\/sign-in/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    });

    await test.step("7. the audit log records each change", async () => {
      const entries: Array<[query: string, action: string]> = [
        [person.email, "user.created"],
        [person.email, "account.password_changed"],
        [person.email, "user.role_changed"],
        [person.email, "user.disabled"],
        [roleName, "role.created"],
        [roleName, "role.updated"],
      ];
      for (const [query, action] of entries) {
        const log = await openPage(page, `/admin/audit?q=${encodeURIComponent(query)}&action=${action}`);
        await expect(log.getByRole("table", { name: "Audit log" }).getByRole("rowheader").first(), action).toBeVisible({
          timeout: FIRST_VISIT_TIMEOUT_MS,
        });
      }
    });

    await supportContext.close();
  });
});
