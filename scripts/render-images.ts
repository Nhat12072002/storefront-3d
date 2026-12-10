/**
 * Renders the store's product photography from the procedural 3D models.
 *
 *   npm run assets:render -- [options]
 *
 *   --kind products|og|editorial   What to render (comma list, default all three)
 *   --only <slug,...>              Only these products / editorial ids
 *   --views <view,...>             Only these product views (hero, angle, side, detail)
 *   --colors <key,...>             Only these colour keys
 *   --force                        Re-render files that already exist (default: skip them)
 *   --all-families                 Also render families whose model is still a placeholder
 *   --out <dir>                    Output root instead of public/ (for test runs)
 *   --base <url>                   Dev server (default http://localhost:3000)
 *
 * Source of truth: SEED_PRODUCTS and buildModelDescriptor (prisma/seed-data), the same data the
 * seed writes to the database, so every image matches its product's descriptor and colours. Which
 * stills a product gets, and how they are encoded, comes from src/lib/product-pictures.ts, which the
 * admin's picture renderer shares.
 * Each image is one visit to /render/product or /render/editorial (development only) in the
 * system Chrome through Playwright; the page draws a supersampled canvas and hands back the
 * encoded image (WebP cut-outs with alpha, JPEG social cards and editorial images).
 *
 * Needs the dev server running (npm run dev).
 */
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium, type Page } from "@playwright/test";

import { buildModelDescriptor } from "../prisma/seed-data/build/model-descriptor";
import { SEED_PRODUCTS, type SeedProduct } from "../prisma/seed-data/products";
import { EDITORIAL_LAYOUTS } from "../src/components/three/editorial/layouts";
import type { RenderCaptureOptions } from "../src/components/three/render/render-capture";
import { encodeRenderInput, RENDER_INPUT_PARAM } from "../src/components/three/render/render-input";
import { productImagePath, productSocialImagePath } from "../src/lib/product-images";
import { JPEG_EDITORIAL_CAPTURE, planProductPictures, type PictureSlot } from "../src/lib/product-pictures";

const KINDS = ["products", "og", "editorial"] as const;
type Kind = (typeof KINDS)[number];

/**
 * Families whose model is still a placeholder volume: they get no photography unless
 * --all-families is passed. Every family is modelled now; list a family here while it is not.
 */
const PLACEHOLDER_FAMILIES: ReadonlySet<string> = new Set<string>();
const FIRST_VISIT_TIMEOUT_MS = 180_000;
const RENDER_TIMEOUT_MS = 90_000;

interface Options {
  kinds: Set<Kind>;
  only: Set<string> | null;
  views: Set<string> | null;
  colors: Set<string> | null;
  force: boolean;
  allFamilies: boolean;
  outDir: string;
  baseUrl: string;
}

interface RenderJob {
  label: string;
  route: "/render/product" | "/render/editorial";
  input: unknown;
  width: number;
  height: number;
  file: string;
  capture: RenderCaptureOptions;
}

function parseList(value: string | undefined): Set<string> | null {
  return value ? new Set(value.split(",").map((item) => item.trim()).filter(Boolean)) : null;
}

function parseOptions(argv: readonly string[]): Options {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index].replace(/^--/, "");
    if (key === "force" || key === "all-families") flags.add(key);
    else values.set(key, argv[(index += 1)] ?? "");
  }
  const kinds = parseList(values.get("kind")) ?? new Set(KINDS);
  const unknown = [...kinds].filter((kind) => !(KINDS as readonly string[]).includes(kind));
  if (unknown.length > 0) throw new Error(`Unknown --kind ${unknown.join(", ")} (expected ${KINDS.join(", ")})`);
  return {
    kinds: kinds as Set<Kind>,
    only: parseList(values.get("only")),
    views: parseList(values.get("views")),
    colors: parseList(values.get("colors")),
    force: flags.has("force"),
    allFamilies: flags.has("all-families"),
    outDir: path.resolve(values.get("out") ?? "public"),
    baseUrl: (values.get("base") ?? "http://localhost:3000").replace(/\/$/, ""),
  };
}

/** Every still of a product, as the admin's renderer plans them too; the first colourway is the default. */
function productSlots(product: SeedProduct): PictureSlot[] {
  return planProductPictures({
    descriptor: buildModelDescriptor(product),
    dimensions: product.dimensions,
    colorKeys: product.colorways.map((colorway) => colorway.key),
  });
}

function slotJob(product: SeedProduct, slot: PictureSlot, options: Options): RenderJob {
  const file = slot.kind === "social" ? productSocialImagePath(product.slug) : productImagePath(product.slug, slot.colorKey, slot.view);
  return {
    label: slot.kind === "social" ? `${product.slug} social card` : `${product.slug} ${slot.colorKey} ${slot.view}`,
    route: "/render/product",
    input: slot.input,
    width: slot.input.width,
    height: slot.input.height,
    file: path.join(options.outDir, file),
    capture: slot.capture,
  };
}

function productJobs(product: SeedProduct, options: Options): RenderJob[] {
  return productSlots(product)
    .filter(
      (slot) =>
        slot.kind === "cutout" &&
        (!options.colors || options.colors.has(slot.colorKey)) &&
        (!options.views || options.views.has(slot.view)),
    )
    .map((slot) => slotJob(product, slot, options));
}

function socialJob(product: SeedProduct, options: Options): RenderJob[] {
  return productSlots(product)
    .filter((slot) => slot.kind === "social")
    .map((slot) => slotJob(product, slot, options));
}

function editorialJobs(options: Options): RenderJob[] {
  return EDITORIAL_LAYOUTS.filter((layout) => layout.scene !== null && (!options.only || options.only.has(layout.id))).map((layout) => ({
    label: `editorial ${layout.id}`,
    route: "/render/editorial",
    input: { id: layout.id },
    width: layout.width,
    height: layout.height,
    file: path.join(options.outDir, "images", "editorial", `${layout.id}.jpg`),
    capture: JPEG_EDITORIAL_CAPTURE,
  }));
}

function planJobs(options: Options): RenderJob[] {
  const products = SEED_PRODUCTS.filter(
    (product) => (options.allFamilies || !PLACEHOLDER_FAMILIES.has(product.model.family)) && (!options.only || options.only.has(product.slug)),
  );
  return [
    ...(options.kinds.has("products") ? products.flatMap((product) => productJobs(product, options)) : []),
    ...(options.kinds.has("og") ? products.flatMap((product) => socialJob(product, options)) : []),
    ...(options.kinds.has("editorial") ? editorialJobs(options) : []),
  ];
}

async function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  );
}

async function renderJob(page: Page, job: RenderJob, options: Options, timeout: number) {
  await page.setViewportSize({ width: job.width, height: job.height });
  const url = `${options.baseUrl}${job.route}?${RENDER_INPUT_PARAM}=${encodeRenderInput(job.input)}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout });
  await page.waitForFunction(() => window.__RENDER_STATE__ === "ready" || window.__RENDER_STATE__ === "error", undefined, { timeout });
  const failure = await page.evaluate(() => (window.__RENDER_STATE__ === "error" ? (window.__RENDER_ERROR__ ?? "unknown error") : null));
  if (failure) throw new Error(failure);
  const dataUrl = await page.evaluate((capture) => {
    const run = window.__RENDER_CAPTURE__;
    if (!run) throw new Error("The render page did not register a capture function");
    return run(capture);
  }, job.capture);
  await mkdir(path.dirname(job.file), { recursive: true });
  await writeFile(job.file, Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
}

async function assertServer(baseUrl: string) {
  const response = await fetch(`${baseUrl}/api/health`).catch(() => null);
  if (!response?.ok) throw new Error(`No dev server at ${baseUrl}. Start it with "npm run dev" and run this again.`);
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const planned = planJobs(options);
  const jobs: RenderJob[] = [];
  for (const job of planned) if (options.force || !(await exists(job.file))) jobs.push(job);
  console.log(`${planned.length} images planned, ${planned.length - jobs.length} already exist, ${jobs.length} to render.`);
  if (jobs.length === 0) return;
  await assertServer(options.baseUrl);

  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--ignore-gpu-blocklist"] });
  const failures: string[] = [];
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    page.on("pageerror", (error) => console.warn(`  page error: ${error.message}`));
    for (const [index, job] of jobs.entries()) {
      const started = Date.now();
      try {
        await renderJob(page, job, options, index === 0 ? FIRST_VISIT_TIMEOUT_MS : RENDER_TIMEOUT_MS);
        console.log(`[${index + 1}/${jobs.length}] ${job.label} -> ${path.relative(process.cwd(), job.file)} (${Date.now() - started} ms)`);
      } catch (error) {
        failures.push(`${job.label}: ${error instanceof Error ? error.message : String(error)}`);
        console.error(`[${index + 1}/${jobs.length}] ${job.label} FAILED`);
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length > 0) {
    console.error(`\n${failures.length} image(s) failed:\n${failures.join("\n")}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
