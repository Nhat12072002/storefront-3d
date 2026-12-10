#!/usr/bin/env node
/**
 * Screenshot + diagnostics helper for the running dev server (system Chrome via Playwright).
 *
 *   node scripts/dev/shot.mjs <path> <out.png> [options]
 *
 * <path> is a route such as "shop/headphones" or "/" or a full URL. In Git Bash a leading "/" is
 * rewritten to a Windows path; that is detected and undone here, so either form works.
 *
 * Options:
 *   --base <url>        Base URL (default http://localhost:3000)
 *   --w <px> --h <px>   Viewport (default 1440x900)
 *   --mobile            Shortcut for a 390x844 touch viewport at 2x
 *   --dsf <n>           Device scale factor (default 1)
 *   --full              Capture the full page instead of the viewport
 *   --selector <css>    Capture only this element (scrolled into view)
 *   --scroll-y <px>     Scroll to this offset before capturing
 *   --scroll-through    Scroll down the whole page first, so lazy images load and scroll reveals
 *                       play, then return to the top (use with --full)
 *   --wait <ms>         Extra settle time after load (default 1200)
 *   --click <css>       Click an element before capturing (repeatable)
 *   --reduced-motion    Emulate prefers-reduced-motion: reduce
 *   --no-webgl          Launch Chrome with WebGL disabled (tests 3D fallbacks)
 *   --software-gl       Use SwiftShader instead of the GPU
 *   --cookie name=value Add a cookie for the base URL (repeatable)
 *   --quality <n>       Write JPEG with this quality when <out> ends in .jpg
 *
 * Prints one JSON object: { status, title, consoleErrors, pageErrors, failedRequests,
 * horizontalOverflowPx, canvasCount, webglRenderer } and exits 1 if the page failed to load.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

function parseArgs(argv) {
  const positional = [];
  const options = { click: [], cookie: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const isFlag = ["full", "mobile", "reduced-motion", "no-webgl", "software-gl", "scroll-through"].includes(key);
    const value = isFlag ? true : argv[(index += 1)];
    if (Array.isArray(options[key])) options[key].push(value);
    else options[key] = value;
  }
  return { positional, options };
}

const { positional, options } = parseArgs(process.argv.slice(2));
const [urlPath, outFile] = positional;
if (!urlPath || !outFile) {
  console.error("Usage: node scripts/dev/shot.mjs <path> <out.png> [options]  (see file header)");
  process.exit(2);
}

const baseUrl = String(options.base ?? "http://localhost:3000").replace(/\/$/, "");
const isMobile = Boolean(options.mobile);
const viewport = {
  width: Number(options.w ?? (isMobile ? 390 : 1440)),
  height: Number(options.h ?? (isMobile ? 844 : 900)),
};
const settleMs = Number(options.wait ?? 1200);

/** Resolve <path> to a URL, undoing Git Bash (MSYS) rewriting of a leading slash. */
function resolveTargetUrl(input) {
  if (/^https?:\/\//i.test(input)) return input;
  let route = input.replace(/^[A-Za-z]:[\\/]Program Files[\\/]Git[\\/]?/i, "/");
  if (!route.startsWith("/")) route = `/${route}`;
  return baseUrl + route;
}
const targetUrl = resolveTargetUrl(urlPath);

// Default: the machine's GPU through ANGLE/D3D11 (works in headless Chrome on this project's dev machines).
// Pass --software-gl on machines without a usable GPU.
function resolveWebglArgs() {
  if (options["no-webgl"]) return ["--disable-gpu", "--disable-3d-apis"];
  if (options["software-gl"]) return ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
  return ["--ignore-gpu-blocklist"];
}
const webglArgs = resolveWebglArgs();

const browser = await chromium.launch({ channel: "chrome", headless: true, args: webglArgs });
const result = { status: 0, title: "", consoleErrors: [], pageErrors: [], failedRequests: [] };
let exitCode = 0;

try {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: Number(options.dsf ?? (isMobile ? 2 : 1)),
    hasTouch: isMobile,
    isMobile,
    reducedMotion: options["reduced-motion"] ? "reduce" : "no-preference",
  });
  if (options.cookie.length > 0) {
    await context.addCookies(
      options.cookie.map((pair) => {
        const [name, ...rest] = String(pair).split("=");
        return { name, value: rest.join("="), url: baseUrl };
      }),
    );
  }
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") result.consoleErrors.push(message.text().slice(0, 400));
  });
  page.on("pageerror", (error) => result.pageErrors.push(String(error.message).slice(0, 400)));
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    if (!failure.includes("ERR_ABORTED")) result.failedRequests.push(`${request.method()} ${request.url()} ${failure}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) result.failedRequests.push(`${response.status()} ${response.url()}`);
  });

  const response = await page.goto(targetUrl, { waitUntil: "load", timeout: 90_000 });
  result.status = response?.status() ?? 0;
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  for (const selector of options.click) {
    await page.click(String(selector), { timeout: 10_000 });
    await page.waitForTimeout(400);
  }
  if (options["scroll-through"]) {
    // One viewport at a time, slow enough for IntersectionObserver reveals and lazy images to fire.
    await page.evaluate(async (stepMs) => {
      const step = Math.round(window.innerHeight * 0.75);
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo({ top: y, behavior: "instant" });
        await new Promise((resolve) => setTimeout(resolve, stepMs));
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    }, 350);
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  }
  if (options["scroll-y"] !== undefined) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Number(options["scroll-y"]));
  }
  await page.waitForTimeout(settleMs);

  result.title = await page.title();
  Object.assign(
    result,
    await page.evaluate(() => {
      const root = document.documentElement;
      const canvases = Array.from(document.querySelectorAll("canvas"));
      let webglRenderer = null;
      try {
        const gl = document.createElement("canvas").getContext("webgl2");
        const info = gl?.getExtension("WEBGL_debug_renderer_info");
        webglRenderer = gl ? (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "webgl2 (renderer hidden)") : null;
      } catch {
        webglRenderer = null;
      }
      return {
        horizontalOverflowPx: Math.max(0, root.scrollWidth - root.clientWidth),
        canvasCount: canvases.length,
        webglRenderer,
      };
    }),
  );

  mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  const isJpeg = /\.jpe?g$/i.test(outFile);
  const imageOptions = isJpeg ? { type: "jpeg", quality: Number(options.quality ?? 88) } : { type: "png" };
  if (options.selector) {
    const element = page.locator(String(options.selector)).first();
    await element.scrollIntoViewIfNeeded({ timeout: 10_000 });
    await page.waitForTimeout(300);
    await element.screenshot({ path: outFile, ...imageOptions });
  } else {
    await page.screenshot({ path: outFile, fullPage: Boolean(options.full), ...imageOptions });
  }
  if (result.status >= 400 || result.status === 0) exitCode = 1;
} catch (error) {
  result.pageErrors.push(`shot.mjs: ${String(error?.message ?? error).slice(0, 400)}`);
  exitCode = 1;
} finally {
  await browser.close();
}

console.log(JSON.stringify(result, null, 2));
process.exit(exitCode);
