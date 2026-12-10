import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

import type { Browser, BrowserContext, Locator, Page, TestInfo } from "@playwright/test";

import { expect, FIRST_VISIT_TIMEOUT_MS, openPage, randomClientAddress, test } from "./fixtures";

/**
 * The appearance settings, end to end: a template saved in the admin changes the colours the store
 * computes (and never the admin's), a reset brings the shipped look back, a pair below AA blocks
 * the save, and a preview shows a draft on the real store to its administrator only.
 *
 * Signed in as the seeded administrator (see admin.spec.ts for the credentials); the session is
 * shared through tests/e2e/.auth, which git ignores. The file ends with the shipped appearance
 * saved, whatever happened in between.
 */
if (!process.env.E2E_ADMIN_EMAIL && !process.env.SEED_ADMIN_EMAIL && existsSync(".env")) process.loadEnvFile(".env");

const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? "",
  password: process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? "",
};
const ADMIN_STATE = path.join("tests", "e2e", ".auth", "appearance-admin.json");
const APPEARANCE_PATH = "/admin/settings/appearance";

/** html's computed background: the page ground (`--color-stone`). */
const MEASURED_GROUND = "rgb(223, 222, 219)";
const DARK_STUDIO_GROUND = "rgb(26, 25, 23)";
const CYANOTYPE_GROUND = "rgb(19, 41, 92)";

/** Radios here are visually hidden inside their <label>: a person clicks the label. */
async function choose(radio: Locator): Promise<void> {
  await radio.locator("xpath=ancestor::label[1]").click();
  await expect(radio).toBeChecked();
}

async function pageGround(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
}

async function newContext(browser: Browser, testInfo: TestInfo, storageState: string | { cookies: []; origins: [] }): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    storageState,
    extraHTTPHeaders: { "x-forwarded-for": randomClientAddress() },
  });
}

/** The template gallery (the live preview holds radios too, inert). */
function templates(main: Locator): Locator {
  return main.getByRole("group", { name: "Template" });
}

async function openEditor(page: Page) {
  const main = await openPage(page, APPEARANCE_PATH);
  await expect(main.getByRole("tab", { name: "Templates" })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  return main;
}

/** Picks a template in the gallery and saves it. */
async function saveTemplate(page: Page, name: string): Promise<void> {
  const main = await openEditor(page);
  await main.getByRole("tab", { name: "Templates" }).click();
  await choose(templates(main).getByRole("radio", { name: new RegExp(name) }));
  await page.getByRole("button", { name: "Save appearance" }).click();
  // The toast, and the live region that reads it out.
  await expect(page.getByText("Saved. The store shows the new appearance.").first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
}

test.describe("appearance settings", () => {
  test.skip(!ADMIN.email || !ADMIN.password, "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (or E2E_ADMIN_*).");
  test.use({ storageState: ADMIN_STATE });

  test.beforeAll(async ({ browser }, testInfo) => {
    mkdirSync(path.dirname(ADMIN_STATE), { recursive: true });
    const context = await newContext(browser, testInfo, { cookies: [], origins: [] });
    const page = await context.newPage();
    const main = await openPage(page, `/account/sign-in?next=${encodeURIComponent("/admin")}`);
    await main.getByRole("textbox", { name: "Email", exact: true }).fill(ADMIN.email);
    await main.getByLabel("Password", { exact: true }).fill(ADMIN.password);
    await main.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    await context.storageState({ path: ADMIN_STATE });
    await context.close();
  });

  test.afterAll(async ({ browser }, testInfo) => {
    // Leave the store as it shipped for the specs that follow.
    const context = await newContext(browser, testInfo, ADMIN_STATE);
    const page = await context.newPage();
    await page.goto("/");
    if ((await pageGround(page)) !== MEASURED_GROUND || (await page.locator("#store-appearance").count()) > 0) {
      await saveTemplate(page, "Measured sound");
    }
    await context.close();
  });

  test("Settings opens Appearance from the admin's navigation", async ({ page, pageErrors }) => {
    await openPage(page, "/admin");
    await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: /^Settings\b/ }).click();
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await main.getByRole("link", { name: "Appearance" }).click();
    await expect(main.getByRole("heading", { level: 1, name: "Appearance" })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(templates(main).getByRole("radio")).toHaveCount(6);
    expect(pageErrors).toEqual([]);
  });

  test("a saved template changes the store's colours, not the admin's, and a reset brings the default back", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/");
    expect(await pageGround(page)).toBe(MEASURED_GROUND);

    await saveTemplate(page, "Dark studio");
    // The admin keeps the shipped design while the store changes.
    expect(await pageGround(page)).toBe(MEASURED_GROUND);

    await openPage(page, "/");
    expect(await pageGround(page)).toBe(DARK_STUDIO_GROUND);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark-studio");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    const headingFont = await page
      .getByRole("main")
      .getByRole("heading", { level: 1 })
      .evaluate((heading) => getComputedStyle(heading).fontFamily);
    expect(headingFont).toMatch(/Geist/);

    // An edit made in the Basics, then reset to the template.
    const main = await openEditor(page);
    await main.getByRole("tab", { name: "Basics" }).click();
    await choose(main.getByRole("radio", { name: "Vermilion" }));
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await main.getByRole("button", { name: "Reset to Dark studio" }).click();
    await expect(main.getByRole("button", { name: "Reset to Dark studio" })).toBeDisabled();
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);

    await saveTemplate(page, "Measured sound");
    await openPage(page, "/");
    expect(await pageGround(page)).toBe(MEASURED_GROUND);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "measured");
    // The shipped appearance prints no stylesheet of its own: globals.css carries it.
    await expect(page.locator("#store-appearance")).toHaveCount(0);
  });

  test("a colour pair below AA blocks the save", async ({ page }) => {
    const main = await openEditor(page);
    await main.getByRole("tab", { name: "Advanced" }).click();
    const secondary = main.getByRole("textbox", { name: /^Secondary text\s*--color-ink-muted$/ });
    await secondary.fill("#cfcfcf");
    await secondary.blur();
    await expect(main.getByText(/pairs? (is|are) below AA/)).toBeVisible();
    await page.getByRole("button", { name: "Save appearance" }).click();
    await expect(page.getByText("Saving waits for contrast", { exact: true })).toBeVisible();
    await expect(main.getByRole("region", { name: "Contrast, WCAG 2.2 AA" })).toBeFocused();

    await main.getByRole("button", { name: "Discard changes" }).click();
    await expect(main.getByText("Every pair passes. This appearance can be saved.")).toBeVisible();
  });

  test("a preview shows the draft on the store to its administrator only", async ({ page, browser }, testInfo) => {
    test.setTimeout(120_000);
    const main = await openEditor(page);
    await choose(templates(main).getByRole("radio", { name: /Cyanotype/ }));
    await page.getByRole("button", { name: "Preview on store" }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    const ribbon = page.getByRole("complementary", { name: "Draft preview" });
    await expect(ribbon).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect.poll(() => pageGround(page)).toBe(CYANOTYPE_GROUND);

    // Another visitor sees the saved store.
    const visitorContext = await newContext(browser, testInfo, { cookies: [], origins: [] });
    const visitor = await visitorContext.newPage();
    await openPage(visitor, "/");
    expect(await pageGround(visitor)).toBe(MEASURED_GROUND);
    await expect(visitor.getByRole("complementary", { name: "Draft preview" })).toHaveCount(0);
    await visitorContext.close();

    // Back in the editor, the draft is waiting; ending the preview drops it.
    await ribbon.getByRole("link", { name: "Back to the editor" }).click();
    await expect(page.getByText("You are editing the draft you previewed on the store.")).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await page.goto("/");
    await page.getByRole("complementary", { name: "Draft preview" }).getByRole("button", { name: "End preview" }).click();
    await expect(page.getByRole("complementary", { name: "Draft preview" })).toHaveCount(0, { timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect.poll(() => pageGround(page)).toBe(MEASURED_GROUND);
  });
});
