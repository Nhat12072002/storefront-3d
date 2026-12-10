import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page, TestInfo } from "@playwright/test";

import { expect, FIRST_VISIT_TIMEOUT_MS, openPage, randomClientAddress, test } from "./fixtures";

/**
 * Seasonal effects, end to end: a season switched on in the admin shows its layer, its ribbon and
 * the visitor's switch on the store, and stays out of checkout until it is added there; with
 * motion reduced a falling effect draws nothing and lanterns hang still; the visitor's switch
 * turns the effect off across pages and visits; a preview shows a season to its administrator only.
 *
 * Signed in as the seeded administrator; the session is kept in tests/e2e/.auth, which git ignores.
 * Every test sets the seasons it needs, and the file ends with the shipped seasons saved.
 */
if (!process.env.E2E_ADMIN_EMAIL && !process.env.SEED_ADMIN_EMAIL && existsSync(".env")) process.loadEnvFile(".env");

const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? "",
  password: process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? "",
};
const ADMIN_STATE = path.join("tests", "e2e", ".auth", "seasons-admin.json");
const SEASONS_PATH = "/admin/settings/seasons";
const SAVED = "Saved. The store follows the new seasons.";
const VALENTINE_RIBBON = "For two: headphones and speakers to share";

type Mode = "By date" | "Always on" | "Off";

async function newContext(browser: Browser, testInfo: TestInfo, options: BrowserContextOptions = {}): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: testInfo.project.use.viewport,
    extraHTTPHeaders: { "x-forwarded-for": randomClientAddress() },
    ...options,
  });
}

/** Radios and checkboxes here are drawn inside their <label>: a person clicks the label. */
async function choose(radio: Locator): Promise<void> {
  await radio.locator("xpath=ancestor::label[1]").click();
  await expect(radio).toBeChecked();
}

async function openEditor(page: Page): Promise<Locator> {
  const main = await openPage(page, SEASONS_PATH);
  await expect(main.getByRole("heading", { level: 2, name: "Seasons" })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  return main;
}

/** Opens a season's settings in the editor. */
async function openSeason(page: Page, id: string): Promise<Locator> {
  const card = page.locator(`#season-${id}`);
  if ((await card.getAttribute("open")) === null) await card.locator("summary").click();
  await expect(card.getByRole("group", { name: "Schedule" })).toBeVisible();
  return card;
}

/** Starts from the shipped seasons, applies `modes` (and `change` on the open editor), saves. */
async function saveSeasons(page: Page, modes: Record<string, Mode>, change?: (page: Page) => Promise<void>): Promise<void> {
  const main = await openEditor(page);
  const restore = main.getByRole("button", { name: "Restore the shipped seasons" });
  if (await restore.isEnabled()) await restore.click();
  for (const [id, mode] of Object.entries(modes)) {
    const card = await openSeason(page, id);
    await choose(card.getByRole("group", { name: "Schedule" }).getByRole("radio", { name: new RegExp(`^${mode}`) }));
  }
  await change?.(page);
  const save = page.getByRole("button", { name: "Save seasons" });
  if (await page.getByText("Unsaved changes").isVisible()) {
    await save.click();
    await expect(page.getByText(SAVED).first()).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
  }
}

function effectCanvas(page: Page, kind?: string): Locator {
  return page.locator(kind ? `canvas[data-season-canvas="${kind}"]` : "canvas[data-season-canvas]");
}

/** The canvas's pixels as a data URL: equal twice running means nothing moved. */
function canvasFrame(canvas: Locator): Promise<string> {
  return canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());
}

/** How many pixels the effect has drawn. */
function paintedPixels(canvas: Locator): Promise<number> {
  return canvas.evaluate((element) => {
    const canvasElement = element as HTMLCanvasElement;
    const context = canvasElement.getContext("2d");
    if (!context) return 0;
    const { data } = context.getImageData(0, 0, canvasElement.width, canvasElement.height);
    let painted = 0;
    for (let index = 3; index < data.length; index += 4) if (data[index] > 0) painted += 1;
    return painted;
  });
}

/** Waits for the effect's engine (loaded once the page is idle) to start drawing. */
async function expectDrawing(canvas: Locator): Promise<void> {
  await expect(canvas).toHaveAttribute("data-drawing", "true", { timeout: FIRST_VISIT_TIMEOUT_MS });
  await expect.poll(() => paintedPixels(canvas), { timeout: 10_000 }).toBeGreaterThan(0);
}

function effectsSwitch(page: Page): Locator {
  return page.getByRole("button", { name: "Seasonal effects" });
}

test.describe("seasonal effects", () => {
  test.skip(!ADMIN.email || !ADMIN.password, "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (or E2E_ADMIN_*).");
  test.use({ storageState: ADMIN_STATE });

  test.beforeAll(async ({ browser }, testInfo) => {
    mkdirSync(path.dirname(ADMIN_STATE), { recursive: true });
    const context = await newContext(browser, testInfo, { storageState: { cookies: [], origins: [] } });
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
    // Leave the store with the seasons it shipped with for the specs that follow.
    const context = await newContext(browser, testInfo, { storageState: ADMIN_STATE });
    await saveSeasons(await context.newPage(), {});
    await context.close();
  });

  test("Settings opens the seasons, and the date check knows the lunar calendar", async ({ page, pageErrors }) => {
    await openPage(page, "/admin/settings");
    await page.getByRole("main").getByRole("link", { name: "Seasonal effects" }).click();
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Seasonal effects" })).toBeVisible({ timeout: FIRST_VISIT_TIMEOUT_MS });
    await expect(main.locator("details[id^=season-]")).toHaveCount(7);
    await expect(main.getByRole("heading", { level: 2, name: "The year ahead" })).toBeVisible();

    // Vietnam welcomes the year of the dog a day before China in 2030: the new moon falls after 16:00 UTC.
    await main.getByRole("textbox", { name: "Day", exact: true }).fill("2030-02-02");
    const answer = main.getByRole("status").filter({ hasText: "Tết 2030" });
    // en-GB writes "Saturday, 2 February 2030"; older ICU data drops the comma.
    await expect(answer).toContainText(/Saturday,? 2 February 2030/);
    await expect(answer).toContainText(/China: Sunday,? 3 February 2030/);
    await expect(answer).toContainText("Tết Nguyên Đán shows");
    expect(pageErrors).toEqual([]);
  });

  test("a season switched on shows its layer, ribbon and switch, and stays out of checkout until added", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    await saveSeasons(page, { valentine: "Always on" });

    const visitorContext = await newContext(browser, testInfo, { storageState: { cookies: [], origins: [] } });
    const visitor = await visitorContext.newPage();
    await openPage(visitor, "/");
    const html = visitor.locator("html");
    await expect(html).toHaveAttribute("data-season", "valentine");
    await expect(html).toHaveAttribute("data-season-effect", "hearts");
    const banner = visitor.getByText(VALENTINE_RIBBON);
    await expect(banner).toBeVisible();
    await expect(visitor.getByText(/^Free standard shipping over/)).toBeHidden();
    await expect(effectsSwitch(visitor)).toHaveAttribute("aria-pressed", "true");

    const canvas = effectCanvas(visitor, "hearts");
    await expectDrawing(canvas);
    await expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(await canvas.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe("none");
    // The layer never takes a click: the header's links work through it.
    await visitor.getByRole("banner").getByRole("link", { name: /home$/i }).first().click();

    // Checkout is for work: nothing there until it is added.
    await openPage(visitor, "/checkout");
    await expect(html).not.toHaveAttribute("data-season", /.*/);
    await visitor.waitForTimeout(1500);
    await expect(effectCanvas(visitor)).toHaveCount(0);

    await saveSeasons(page, { valentine: "Always on" }, async (admin) => {
      const card = admin.locator("#season-valentine");
      await card.getByRole("checkbox", { name: "Checkout" }).check();
    });
    await openPage(visitor, "/checkout");
    await expectDrawing(effectCanvas(visitor, "hearts"));
    // The effect only: no season mark for the accent, no ribbon, and a switch of its own.
    await expect(html).not.toHaveAttribute("data-season", /.*/);
    await expect(visitor.getByText(VALENTINE_RIBBON)).toHaveCount(0);
    await expect(effectsSwitch(visitor)).toBeVisible();
    await visitorContext.close();

    // The admin was not added, so it draws nothing.
    await openPage(page, "/admin");
    await page.waitForTimeout(1500);
    await expect(effectCanvas(page)).toHaveCount(0);
  });

  test("with motion reduced a falling effect draws nothing and lanterns hang still", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    await saveSeasons(page, { valentine: "Always on" });
    const still = await newContext(browser, testInfo, { storageState: { cookies: [], origins: [] }, reducedMotion: "reduce" });
    const reader = await still.newPage();
    await openPage(reader, "/");
    await expect(reader.locator("html")).toHaveAttribute("data-season", "valentine");
    await expect(reader.getByText(VALENTINE_RIBBON)).toBeVisible();
    // Nothing would move, so there is nothing to switch off.
    await expect(reader.locator("html")).not.toHaveAttribute("data-season-effect", /.*/);
    await expect(effectsSwitch(reader)).toBeHidden();
    await reader.waitForTimeout(2500);
    await expect(effectCanvas(reader)).toHaveCount(0);

    await saveSeasons(page, { "mid-autumn": "Always on" });
    await openPage(reader, "/");
    const lanterns = effectCanvas(reader, "lanterns");
    await expect(lanterns).toHaveAttribute("data-still", "true");
    await expectDrawing(lanterns);
    const first = await canvasFrame(lanterns);
    await reader.waitForTimeout(900);
    expect(await canvasFrame(lanterns)).toBe(first);
    await expect(effectsSwitch(reader)).toBeVisible();
    await still.close();

    // For everyone else the lanterns sway.
    const moving = await newContext(browser, testInfo, { storageState: { cookies: [], origins: [] }, reducedMotion: "no-preference" });
    const visitor = await moving.newPage();
    await openPage(visitor, "/");
    const swaying = effectCanvas(visitor, "lanterns");
    await expectDrawing(swaying);
    await expect(swaying).not.toHaveAttribute("data-still", /.*/);
    const before = await canvasFrame(swaying);
    await visitor.waitForTimeout(400);
    expect(await canvasFrame(swaying)).not.toBe(before);
    await moving.close();
  });

  test("the visitor's switch turns the effect off, across pages and visits", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    await saveSeasons(page, { valentine: "Always on" });
    const context = await newContext(browser, testInfo, { storageState: { cookies: [], origins: [] } });
    const visitor = await context.newPage();
    await openPage(visitor, "/");
    await expectDrawing(effectCanvas(visitor, "hearts"));

    await effectsSwitch(visitor).click();
    await expect(effectsSwitch(visitor)).toHaveAttribute("aria-pressed", "false");
    await expect(effectCanvas(visitor)).toHaveCount(0);
    await expect(visitor.locator("html")).toHaveAttribute("data-effects", "off");
    // The ribbon is not an effect: it stays.
    await expect(visitor.getByText(VALENTINE_RIBBON)).toBeVisible();

    // A client navigation: the stage, not the inline script, keeps the choice on the next page.
    await visitor.getByRole("main").getByRole("link", { name: "See the whole range" }).click();
    await expect(visitor).toHaveURL(/\/shop/);
    await visitor.waitForTimeout(1500);
    await expect(effectCanvas(visitor)).toHaveCount(0);

    await visitor.reload();
    await expect(visitor.locator("html")).toHaveAttribute("data-effects", "off");
    await expect(effectsSwitch(visitor)).toHaveAttribute("aria-pressed", "false");
    await visitor.waitForTimeout(2500);
    await expect(effectCanvas(visitor)).toHaveCount(0);

    await effectsSwitch(visitor).click();
    await expect(effectsSwitch(visitor)).toHaveAttribute("aria-pressed", "true");
    await expectDrawing(effectCanvas(visitor, "hearts"));
    await context.close();
  });

  test("a preview shows a season on the store to its administrator only", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    await saveSeasons(page, { valentine: "Always on" });
    await openEditor(page);
    const card = await openSeason(page, "halloween");
    await card.getByRole("button", { name: "Preview on store" }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: FIRST_VISIT_TIMEOUT_MS });
    const bar = page.getByRole("complementary", { name: "Season preview" });
    await expect(bar).toContainText("Previewing Halloween, only you see it");
    await expect(page.locator("html")).toHaveAttribute("data-season", "halloween");
    await expect(page.locator("html")).toHaveAttribute("data-season-preview", "");
    await expectDrawing(effectCanvas(page, "bats"));

    // Another visitor sees the saved season.
    const visitorContext = await newContext(browser, testInfo, { storageState: { cookies: [], origins: [] } });
    const visitor = await visitorContext.newPage();
    await openPage(visitor, "/");
    await expect(visitor.locator("html")).toHaveAttribute("data-season", "valentine");
    await expect(visitor.getByRole("complementary", { name: "Season preview" })).toHaveCount(0);
    await visitorContext.close();

    await bar.getByRole("button", { name: "End preview" }).click();
    await expect(bar).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-season", "valentine");
    await expect(page.locator("html")).not.toHaveAttribute("data-season-preview", /.*/);
  });

  test("the ribbon and the switch fit a phone @mobile", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    await saveSeasons(page, { valentine: "Always on" });
    const context = await newContext(browser, testInfo, {
      storageState: { cookies: [], origins: [] },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: testInfo.project.use.deviceScaleFactor,
    });
    const visitor = await context.newPage();
    await openPage(visitor, "/");
    await expect(visitor.getByText(VALENTINE_RIBBON)).toBeInViewport();
    await expect(effectsSwitch(visitor)).toBeInViewport();
    await expectDrawing(effectCanvas(visitor, "hearts"));
    const overflow = await visitor.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await context.close();
  });
});
