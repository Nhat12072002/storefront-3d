import type { Page } from "@playwright/test";

import { expect, openPage, openProduct, pickSwatch, PRODUCTS, test } from "./fixtures";

const { sottoOne } = PRODUCTS;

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

test.describe("3d", () => {
  test("the 3D thumbnail opens the live view, or says why it cannot", async ({ page }) => {
    test.setTimeout(90_000);
    const top = await openProduct(page, sottoOne);
    const gallery = top.getByRole("figure", { name: new RegExp(sottoOne.name) });
    const open3d = gallery.getByRole("button", { name: "3D view" });
    const isCapable = await hasHardwareWebGL(page);

    await open3d.click();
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

    await gallery.getByRole("button", { name: "3D view" }).click();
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
    await gallery.getByRole("button", { name: "3D view" }).click();
    if (isCapable) {
      await expect(gallery.getByRole("button", { name: "Reset view" })).toBeVisible({ timeout: LIVE_VIEW_TIMEOUT_MS });
    } else {
      await expect(page.getByText("3D view unavailable", { exact: true })).toBeVisible();
    }
    await pickSwatch(top.getByRole("radio", { name: "Stone" }));
    await expect(page).toHaveURL(/[?&]color=stone\b/);

    expect(pageErrors.map((error) => error.message)).toEqual([]);
  });
});
