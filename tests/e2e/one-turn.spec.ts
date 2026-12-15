import type { Locator, Page } from "@playwright/test";

import { cartDrawer, expect, openPage, test } from "./fixtures";

/**
 * Home 03, One turn: the Okuri TT-1 turned once round by scrolling. The scroll position is the
 * single source of truth, so every check here moves the page (keys on the ruler, the skip link)
 * and reads what the section shows back.
 */

const TITLE = "Every side of the TT-1.";
const COLLECTIONS_TITLE = "Equipment chosen to work together.";

/** The turn's stills in the showcase colour (src/lib/showcase-stills.ts); θ 0 is the hero cut-out. */
const TURN_STILLS = [
  "/images/products/okuri-tt1/walnut-hero.webp",
  "/images/turn/okuri-tt1/walnut-090.webp",
  "/images/turn/okuri-tt1/walnut-180.webp",
  "/images/turn/okuri-tt1/walnut-270.webp",
] as const;

/** The live view may download three.js, prepare the model and compile shaders first. */
const LIVE_TIMEOUT_MS = 45_000;

/** The same question the store asks before it mounts a canvas: hardware-accelerated WebGL 2. */
function hasHardwareWebGL(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  });
}

function oneTurn(page: Page): Locator {
  return page.getByRole("region", { name: TITLE });
}

/**
 * Opens the home page and waits until it is settled: smooth scrolling starts after hydration, and
 * a glide begun before it would be taken over half way.
 */
async function openHome(page: Page): Promise<Locator> {
  await openPage(page, "/");
  await page.waitForLoadState("networkidle");
  return oneTurn(page);
}

/** Scrolls to `progress` (0..1) of the pinned turn, as a visitor's scroll would. */
async function scrollThroughTurn(section: Locator, progress: number): Promise<void> {
  await section.evaluate((element, share) => {
    const rect = element.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    window.scrollTo({ top: top + share * (rect.height - window.innerHeight), behavior: "instant" });
  }, progress);
}

test.describe("One turn", () => {
  test("the ruler turns the product stop by stop from the keyboard", async ({ page, pageErrors }) => {
    const section = await openHome(page);
    const slider = section.getByRole("slider", { name: "Turn" });

    await scrollThroughTurn(section, 0);
    await slider.focus();
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await slider.press("PageUp");
    await expect(section.getByText("Turn 090°")).toBeVisible();
    await expect(slider).toHaveAttribute("aria-valuenow", "90");
    await expect(slider).toHaveAttribute("aria-valuetext", "90 degrees, Arm");
    const active = section.locator('li[aria-current="step"]');
    await expect(active).toHaveCount(1);
    await expect(active).toContainText("Arm");
    await expect(active).toContainText("Set up before it ships.");

    await slider.press("End");
    await expect(section.getByText("Turn 360°")).toBeVisible();
    await expect(slider).toHaveAttribute("aria-valuenow", "360");
    await expect(active).toContainText("Output");
    expect(pageErrors).toEqual([]);
  });

  test("skip the turn lands on the next section's heading", async ({ page }) => {
    const section = await openHome(page);
    const skip = section.getByRole("link", { name: "Skip the turn" });

    // The section's first stop for the keyboard.
    const firstFocusable = await section.evaluate((element) => element.querySelector("a[href], button, [tabindex='0']")?.textContent);
    expect(firstFocusable).toBe("Skip the turn");

    await skip.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: COLLECTIONS_TITLE })).toBeFocused();
    await expect.poll(() => section.evaluate((element) => element.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
  });

  test("reduced motion shows the turn at rest, view by view", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openPage(page, "/");
    const section = oneTurn(page);
    await section.scrollIntoViewIfNeeded();

    // Every rendered still is one view (θ 0 is the hero cut-out; the others arrive with the renders).
    const present = await Promise.all(TURN_STILLS.map(async (path) => (await page.request.get(path)).ok()));
    const viewCount = present.filter(Boolean).length;
    expect(viewCount).toBeGreaterThan(0);
    await expect(section.getByRole("figure")).toHaveCount(viewCount);
    await expect(section.getByRole("figure").first()).toContainText("01");
    await expect(section.getByRole("figure").first()).toContainText("Platter");

    const framePosition = await section.evaluate((element) => getComputedStyle(element.firstElementChild as Element).position);
    expect(framePosition).toBe("static");
    await expect(section.getByRole("slider")).toHaveCount(0);
    await expect(section.locator("canvas")).toHaveCount(0);
    await expect(section).toHaveAttribute("data-turn-state", "static");
  });

  test("adds the chosen finish to the cart", async ({ page }) => {
    const section = await openHome(page);
    await scrollThroughTurn(section, 0);

    const finish = section.getByRole("radiogroup", { name: "Finish" });
    await finish.getByRole("radio", { name: "Black" }).click();
    await expect(finish.getByRole("radio", { name: "Black" })).toHaveAttribute("aria-checked", "true");
    await expect(section.getByRole("link", { name: "See the Okuri TT-1" })).toHaveAttribute("href", /\?color=black$/);

    await section.getByRole("button", { name: /^Add to cart/ }).click();
    const drawer = cartDrawer(page);
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("Okuri TT-1");
    await expect(drawer).toContainText("Black");
  });

  test("plays live on capable devices, with the platter under the visitor's control", async ({ page }) => {
    const section = await openHome(page);
    test.skip(!(await hasHardwareWebGL(page)), "No hardware WebGL 2: the stills turn instead (the flipbook).");
    await scrollThroughTurn(section, 0.02);

    await expect(section).toHaveAttribute("data-turn-state", "live", { timeout: LIVE_TIMEOUT_MS });
    await expect(section.locator("canvas")).toHaveCount(1);
    const speed = section.getByRole("radiogroup", { name: "Platter speed" });
    // No auto-start in an automated browser: the platter waits for the visitor.
    await expect(speed.getByRole("radio", { name: "Stop" })).toHaveAttribute("aria-checked", "true");
    await speed.getByRole("radio", { name: "33⅓ rpm" }).click();
    await expect(speed.getByRole("radio", { name: "33⅓ rpm" })).toHaveAttribute("aria-checked", "true");
    await speed.getByRole("radio", { name: "33⅓ rpm" }).press("ArrowRight");
    await expect(speed.getByRole("radio", { name: "45 rpm" })).toHaveAttribute("aria-checked", "true");
    await expect(speed.getByRole("radio", { name: "45 rpm" })).toBeFocused();
  });

  test("fits a phone, with the ruler and Add to cart in the frame @mobile", async ({ page }) => {
    const section = await openHome(page);
    await scrollThroughTurn(section, 0.25);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(section.getByRole("slider", { name: "Turn" })).toBeInViewport();
    await expect(section.getByRole("button", { name: /^Add to cart/ })).toBeInViewport();
    await expect(section.getByRole("radiogroup", { name: "Finish" })).toBeInViewport();
  });
});
