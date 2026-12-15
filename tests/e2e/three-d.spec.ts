import type { Locator, Page } from "@playwright/test";

import { expect, openPage, openProduct, pickSwatch, PRODUCTS, test, waitForHydration, type ProductRef } from "./fixtures";

const { sottoOne, okuriTt1, calderDrift } = PRODUCTS;

/** The live view may download three.js and compile shaders first. */
const LIVE_VIEW_TIMEOUT_MS = 45_000;

/** The same question the store asks before it mounts a canvas: hardware-accelerated WebGL 2. */
function hasHardwareWebGL(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  });
}

/** The live view's readout, "AZ 332° EL 21°" (drawn over the canvas, hidden from assistive technology). */
function readout(gallery: Locator): Locator {
  return gallery.getByText(/^AZ \d{3}° EL \d{2}°$/);
}

/**
 * Clicks the 360° thumbnail once the gallery has hydrated: the thumbnail and the still are React
 * handlers, so a click or a drag before hydration is lost.
 */
async function clickLiveThumb(thumb: Locator): Promise<void> {
  await waitForHydration(thumb);
  await thumb.click();
}

/** Opens the product's live view from its 360° thumbnail and waits until it can be steered. */
async function openLiveView(page: Page, product: ProductRef): Promise<Locator> {
  const top = await openProduct(page, product);
  const gallery = top.getByRole("figure", { name: new RegExp(product.name) });
  await clickLiveThumb(gallery.getByRole("button", { name: "3D view" }));
  await expect(gallery.getByRole("button", { name: "Reset view" })).toBeVisible({ timeout: LIVE_VIEW_TIMEOUT_MS });
  return gallery;
}

/** A finger dragged across the page from one point to another (Chrome's own touch input, so it scrolls). */
async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const steps = 8;
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  for (let step = 1; step <= steps; step += 1) {
    const point = { x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps };
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await session.detach();
}

test.describe("3d", () => {
  test("the 3D thumbnail opens the live view, or says why it cannot", async ({ page }) => {
    test.setTimeout(90_000);
    const top = await openProduct(page, sottoOne);
    const gallery = top.getByRole("figure", { name: new RegExp(sottoOne.name) });
    const open3d = gallery.getByRole("button", { name: "3D view" });
    const isCapable = await hasHardwareWebGL(page);

    await clickLiveThumb(open3d);
    if (isCapable) {
      const view = gallery.getByRole("img", { name: /3D view/ });
      await expect(view).toBeVisible();
      await expect(open3d).toHaveAttribute("aria-pressed", "true");
      // The canvas is the live view itself: it has no role, so it is found by its element.
      await expect(view.locator("canvas")).toBeVisible({ timeout: LIVE_VIEW_TIMEOUT_MS });
      await expect(gallery.getByRole("button", { name: "Reset view" })).toBeVisible({ timeout: LIVE_VIEW_TIMEOUT_MS });
    } else {
      await expect(page.getByText("3D view unavailable", { exact: true })).toBeVisible();
      await expect(open3d).toHaveCount(0);
    }
  });

  test("without WebGL the stage keeps the stills and says so", async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      const webgl = new Set(["webgl", "webgl2", "experimental-webgl"]);
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (webgl.has(type)) return null;
        return (getContext as (this: HTMLCanvasElement, ...args: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    const top = await openProduct(page, sottoOne);
    const gallery = top.getByRole("figure", { name: new RegExp(sottoOne.name) });

    await clickLiveThumb(gallery.getByRole("button", { name: "3D view" }));
    await expect(page.getByText("3D view unavailable", { exact: true })).toBeVisible();
    await expect(gallery.getByRole("button", { name: "3D view" })).toHaveCount(0);
    await expect(gallery.getByRole("img", { name: /3D view/ })).toHaveCount(0);
    await expect(gallery.getByRole("list", { name: "Views" }).getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(gallery.getByRole("img", { name: new RegExp(`^${sottoOne.name} in `) })).toBeVisible();
  });

  test("the home page and a product page raise no page errors", async ({ page, pageErrors }) => {
    test.setTimeout(90_000);
    const main = await openPage(page, "/");
    const isCapable = await hasHardwareWebGL(page);
    if (isCapable) {
      // Capable devices swap the hero's still for a live canvas once the page is idle.
      await expect(main.getByRole("button", { name: /(pause|resume) motion/i })).toBeVisible({
        timeout: LIVE_VIEW_TIMEOUT_MS,
      });
    } else {
      await page.waitForLoadState("networkidle");
    }

    const top = await openProduct(page, sottoOne);
    const gallery = top.getByRole("figure", { name: new RegExp(sottoOne.name) });
    await clickLiveThumb(gallery.getByRole("button", { name: "3D view" }));
    if (isCapable) {
      await expect(gallery.getByRole("button", { name: "Reset view" })).toBeVisible({ timeout: LIVE_VIEW_TIMEOUT_MS });
    } else {
      await expect(page.getByText("3D view unavailable", { exact: true })).toBeVisible();
    }
    await pickSwatch(top.getByRole("radio", { name: "Stone" }));
    await expect(page).toHaveURL(/[?&]color=stone\b/);

    expect(pageErrors.map((error) => error.message)).toEqual([]);
  });
  test("the 360° thumbnail shows its label and keeps the 3D view name", async ({ page }) => {
    const top = await openProduct(page, okuriTt1);
    const gallery = top.getByRole("figure", { name: new RegExp(okuriTt1.name) });
    const open3d = gallery.getByRole("list", { name: "Views" }).getByRole("button", { name: "3D view" });

    await expect(open3d).toHaveAccessibleName("360° 3D view");
    await expect(open3d).toContainText("360°");
    await expect(gallery.getByRole("button", { name: "Turn in 3D" })).toBeVisible();
  });

  test("the Turn in 3D pill and a sideways mouse drag on the still open the live view", async ({ page }) => {
    test.setTimeout(90_000);
    const top = await openProduct(page, okuriTt1);
    const gallery = top.getByRole("figure", { name: new RegExp(okuriTt1.name) });
    const open3d = gallery.getByRole("button", { name: "3D view" });
    const isCapable = await hasHardwareWebGL(page);
    const still = gallery.getByRole("img", { name: new RegExp(`^${okuriTt1.name} in `) });
    await still.scrollIntoViewIfNeeded();
    const box = await still.boundingBox();
    if (!box) throw new Error("The still has no box");
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await waitForHydration(open3d);

    // A nudge under 12 px is a click, not a turn.
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 8, start.y, { steps: 2 });
    await page.mouse.up();
    await expect(open3d).toHaveAttribute("aria-pressed", "false");

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x - 40, start.y + 4, { steps: 4 });
    await page.mouse.up();
    if (isCapable) {
      await expect(open3d).toHaveAttribute("aria-pressed", "true");
      await expect(gallery.getByRole("img", { name: /3D view/ })).toBeVisible();
      await expect(gallery.getByRole("button", { name: "Turn in 3D" })).toHaveCount(0);
      // Back on a still, the pill opens it again from the keyboard, and focus moves on to the view.
      await gallery.getByRole("button", { name: "Front view" }).click();
      await gallery.getByRole("button", { name: "Turn in 3D" }).focus();
      await page.keyboard.press("Enter");
      await expect(open3d).toHaveAttribute("aria-pressed", "true");
      await expect(gallery.getByRole("img", { name: /3D view/ })).toBeFocused();
    } else {
      await expect(page.getByText("3D view unavailable", { exact: true })).toBeVisible();
      await expect(gallery.getByRole("button", { name: "Turn in 3D" })).toHaveCount(0);
    }
  });

  test("the live view turns all the way round, to named angles and once", async ({ page }) => {
    test.setTimeout(120_000);
    await openProduct(page, okuriTt1);
    test.skip(!(await hasHardwareWebGL(page)), "Live 3D needs hardware WebGL");
    const gallery = await openLiveView(page, okuriTt1);
    const view = gallery.getByRole("img", { name: /3D view/ });
    const angles = gallery.getByRole("group", { name: "Angles" });
    const announcement = gallery.locator('[aria-live="polite"]');

    // An automated browser skips the intro swing, so the view rests on the front still's heading.
    await expect(readout(gallery)).toHaveText("AZ 332° EL 21°");
    await expect(angles.getByRole("button", { name: "Front", exact: true })).toHaveAttribute("aria-pressed", "true");

    // 13 steps of 15° go past the old 150° limit (it stopped at 122°).
    await view.focus();
    for (let step = 0; step < 13; step += 1) await page.keyboard.press("ArrowLeft");
    await expect(readout(gallery)).toHaveText(/^AZ 167° /);
    await expect(announcement).toHaveText("Turned to back");
    await expect(angles.getByRole("button", { pressed: true })).toHaveCount(0);

    await angles.getByRole("button", { name: "Side", exact: true }).click();
    await expect(readout(gallery)).toHaveText("AZ 090° EL 09°");
    await expect(angles.getByRole("button", { name: "Side", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(announcement).toHaveText("Turned to right side");

    // Surface keys: End shows the back of the front view, PageUp a quarter turn, Shift an eighth.
    await view.focus();
    await page.keyboard.press("End");
    await expect(readout(gallery)).toHaveText("AZ 152° EL 21°");
    await expect(angles.getByRole("button", { name: "Back", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("PageUp");
    await expect(readout(gallery)).toHaveText(/^AZ 242° /);
    await page.keyboard.press("Shift+ArrowRight");
    await expect(readout(gallery)).toHaveText(/^AZ 197° /);
    await page.keyboard.press("Home");
    await expect(readout(gallery)).toHaveText("AZ 332° EL 21°");

    // Turn once moves on its own until Stop turning, which leaves the view where it got to.
    await gallery.getByRole("button", { name: "Turn once" }).click();
    const stop = gallery.getByRole("button", { name: "Stop turning" });
    await expect(stop).toBeVisible();
    await expect(readout(gallery)).not.toHaveText(/^AZ 33[12]° /, { timeout: 6_000 });
    await stop.click();
    await expect(gallery.getByRole("button", { name: "Turn once" })).toBeVisible();
    await page.waitForTimeout(500);
    const stopped = await readout(gallery).textContent();
    await page.waitForTimeout(1_000);
    await expect(readout(gallery)).toHaveText(stopped ?? "");
    await expect(announcement).toHaveText(/^Turned to /);
  });

  test("the parts turn the live view to face each part, opening the cups for one inside", async ({ page }) => {
    test.setTimeout(120_000);
    await openProduct(page, calderDrift);
    test.skip(!(await hasHardwareWebGL(page)), "Live 3D needs hardware WebGL");
    const gallery = await openLiveView(page, calderDrift);
    const parts = gallery.getByRole("group", { name: "Parts" });
    const exploded = gallery.getByRole("button", { name: "Exploded view" });
    const driver = parts.getByRole("button", { name: "3 Driver, 35 mm dynamic" });
    const headband = parts.getByRole("button", { name: "7 Headband" });

    await expect(parts.getByRole("button")).toHaveCount(7);
    await expect(parts.getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(exploded).toHaveAttribute("aria-pressed", "false");

    // The driver sits inside the cup: the cups open first, then the view turns to face it.
    await driver.click();
    await expect(driver).toHaveAttribute("aria-pressed", "true");
    await expect(exploded).toHaveAttribute("aria-pressed", "true");
    await expect(readout(gallery)).toHaveText(/^AZ 054° /);
    await expect(parts).toContainText("35 mm dynamic");

    // Another part takes the mark over; pressed again, it lets go.
    await headband.click();
    await expect(readout(gallery)).toHaveText(/^AZ 012° /);
    await expect(headband).toHaveAttribute("aria-pressed", "true");
    await expect(driver).toHaveAttribute("aria-pressed", "false");
    await headband.click();
    await expect(parts.getByRole("button", { pressed: true })).toHaveCount(0);
  });

  test("@mobile a swipe on the still scrolls the page and does not open the 3D view", async ({ page }) => {
    const top = await openProduct(page, okuriTt1);
    const gallery = top.getByRole("figure", { name: new RegExp(okuriTt1.name) });
    const still = gallery.getByRole("img", { name: new RegExp(`^${okuriTt1.name} in `) });
    await still.scrollIntoViewIfNeeded();
    const box = await still.boundingBox();
    if (!box) throw new Error("The still has no box");
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const scrollBefore = await page.evaluate(() => window.scrollY);

    await swipe(page, { x: center.x, y: center.y + 120 }, { x: center.x, y: center.y - 120 });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore + 40);
    await swipe(page, { x: center.x + 100, y: center.y }, { x: center.x - 100, y: center.y });

    await expect(gallery.getByRole("button", { name: "3D view" })).toHaveAttribute("aria-pressed", "false");
    await expect(gallery.getByRole("img", { name: /3D view/ })).toHaveCount(0);
    await expect(page.getByText("3D view unavailable", { exact: true })).toHaveCount(0);
  });
});
