import type { Locator, Page } from "@playwright/test";

import { expect, openPage, openProduct, test, type ProductRef } from "./fixtures";

/**
 * Anatomy: an over-ear product taken apart as its plate passes through the viewport, drawn as a
 * numbered parts drawing beside its parts list. Home 05 draws the Calder Drift; product pages of
 * over-ear products draw their own. The list carries the content (the plate's balloons are
 * decorative), so the checks read the list, the stills and the stage's state.
 */

const HOME_TITLE = "Measured first, then lived with.";
const calderDrift: ProductRef = { slug: "calder-drift", name: "Calder Drift" };
const okuriTt1: ProductRef = { slug: "okuri-tt1", name: "Okuri TT-1" };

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

function homeAnatomy(page: Page): Locator {
  return page.getByRole("region", { name: HOME_TITLE });
}

/** The drawing's figure, which carries the stage's state (static, still or live). */
function drawing(section: Locator): Locator {
  return section.locator("[data-anatomy-state]");
}

/** Opens the home page once it is settled (smooth scrolling starts after hydration). */
async function openHome(page: Page): Promise<Locator> {
  await openPage(page, "/");
  await page.waitForLoadState("networkidle");
  return homeAnatomy(page);
}

/**
 * Scrolls so the plate's passage through the viewport is `q`: 0 when its top meets the bottom of
 * the viewport, 1 when its bottom meets the top.
 */
async function scrollPlateTo(section: Locator, q: number): Promise<void> {
  await drawing(section).evaluate((figure, passage) => {
    const plate = figure.querySelector(".ground-stone") ?? figure;
    const rect = plate.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    window.scrollTo({ top: Math.max(0, top - window.innerHeight + passage * (window.innerHeight + rect.height)), behavior: "instant" });
  }, q);
}

/** The numbers of the page's section labels ("01", "02", ...), in reading order. */
function sectionNumbers(page: Page): Promise<number[]> {
  return page
    .getByRole("main")
    .locator("[data-line-receiver] > span:first-child")
    .evaluateAll((spans) => spans.map((span) => Number(span.textContent)));
}

function consecutive(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1);
}

test.describe("Anatomy", () => {
  test("the home drawing lists the parts with their notes from the spec sheet", async ({ page, pageErrors }) => {
    const section = await openHome(page);
    await section.scrollIntoViewIfNeeded();

    const parts = section.getByRole("list").filter({ has: page.getByText("Ear cushion") });
    await expect(parts.getByRole("listitem")).toHaveCount(7);
    await expect(parts.getByRole("listitem").filter({ hasText: "Driver" })).toContainText("35 mm dynamic");
    await expect(parts.getByRole("listitem").first()).toContainText("Woven fabric over foam");
    await expect(section.getByText("Calder Drift, taken apart")).toBeVisible();
    await expect(section.getByRole("link", { name: "See the Calder Drift" })).toHaveAttribute("href", /\/products\/calder-drift\?color=moss$/);
    expect(pageErrors).toEqual([]);
  });

  test("over-ear product pages take the product apart, in numbered order", async ({ page, pageErrors }) => {
    await openProduct(page, calderDrift);
    const section = page.getByRole("region", { name: "Calder Drift, taken apart." });
    await expect(section.getByRole("heading", { level: 2, name: "Calder Drift, taken apart." })).toBeAttached();
    await expect(section).toContainText("Scroll to take it apart. Each note comes from its spec sheet.");
    await expect(section.getByRole("listitem").filter({ hasText: "Driver" })).toContainText("35 mm dynamic");
    await expect(section.getByText(/^Fig\. 05/i)).toBeAttached();
    const numbers = await sectionNumbers(page);
    expect(numbers).toEqual(consecutive(numbers.length));

    await openProduct(page, okuriTt1);
    await expect(page.getByRole("heading", { name: /taken apart/ })).toHaveCount(0);
    const turntableNumbers = await sectionNumbers(page);
    expect(turntableNumbers).toEqual(consecutive(turntableNumbers.length));
    expect(pageErrors).toEqual([]);
  });

  test("reduced motion shows the product taken apart at rest, with its list", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openPage(page, "/");
    const section = homeAnatomy(page);
    await section.scrollIntoViewIfNeeded();

    await expect(drawing(section)).toHaveAttribute("data-anatomy-state", "static");
    await expect(section.getByRole("img", { name: /Calder Drift in Moss/ }).first()).toBeVisible();
    await expect(section.getByRole("listitem").filter({ hasText: "Driver" })).toBeVisible();
    await expect(section.locator("canvas")).toHaveCount(0);
  });

  test("comes apart and goes back together with the scroll on capable devices", async ({ page, pageErrors }) => {
    test.setTimeout(90_000);
    const section = await openHome(page);
    test.skip(!(await hasHardwareWebGL(page)), "No hardware WebGL 2: the exploded still stands in.");
    const readout = drawing(section).locator("[aria-hidden] .type-figure > span").first();

    await scrollPlateTo(section, 0.1);
    await expect(drawing(section)).toHaveAttribute("data-anatomy-state", "live", { timeout: LIVE_TIMEOUT_MS });
    await expect(section.locator("canvas")).toHaveCount(1);
    await expect(readout).toHaveText("000");

    await scrollPlateTo(section, 0.8);
    await expect(readout).toHaveText("100");
    await expect(drawing(section).locator("[data-shown]")).toHaveCount(1);

    await scrollPlateTo(section, 0.1);
    await expect(readout).toHaveText("000");
    await expect(drawing(section).locator("[data-shown]")).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test("fits a phone, the list under the plate @mobile", async ({ page }) => {
    const section = await openHome(page);
    await scrollPlateTo(section, 0.5);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const plate = await drawing(section).locator(".ground-stone").boundingBox();
    const list = await section.getByRole("listitem").first().boundingBox();
    expect(plate && list && list.y).toBeGreaterThan((plate?.y ?? 0) + (plate?.height ?? 0));
  });
});
