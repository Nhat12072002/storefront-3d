/**
 * Renders the store's product photography from the procedural 3D models.
 *
 *   npm run assets:render -- [options]
 *
 *   --kind products|og|editorial|turn|anatomy
 *                                  What to render (comma list, default all of them)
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
 * The home showcase's stills (src/lib/showcase-stills.ts) are cut-outs too:
 * - turn: One turn's product (src/config/showcase.ts) at θ 90, 180 and 270, at the elevation the
 *   live turn holds there (TURN_STOPS), framed by the turn framing (θ 0 is the hero cut-out).
 * - anatomy: every over-ear product's default colour, and the showcase's own colour, taken apart
 *   at ANATOMY_STILL_VIEW, with a dots file of where each part (src/lib/three/product-parts.ts)
 *   falls on the picture. Re-render them with --force when a family model or a seed changes.
 * Showcase stills are kept under SHOWCASE_STILL_MAX_BYTES: the encoder quality steps down until the
 * file fits.
 *
 * Needs the dev server running (npm run dev).
 */
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium, type Page } from "@playwright/test";

import { buildModelDescriptor } from "../prisma/seed-data/build/model-descriptor";
import { SEED_PRODUCTS, type SeedProduct } from "../prisma/seed-data/products";
import { TURN_STOPS } from "../src/components/home/turn/turn-config";
import { EDITORIAL_LAYOUTS } from "../src/components/three/editorial/layouts";
import type { RenderCaptureOptions } from "../src/components/three/render/render-capture";
import {
  encodeRenderInput,
  productRenderInputSchema,
  RENDER_INPUT_PARAM,
  type RenderAnchor,
} from "../src/components/three/render/render-input";
import { progressForTheta, sampleTurn } from "../src/components/three/turn/dwell-curve";
import { SHOWCASE } from "../src/config/showcase";
import { PRODUCT_IMAGE_SIZE, productImagePath, productSocialImagePath } from "../src/lib/product-images";
import { CUTOUT_CAPTURE, JPEG_EDITORIAL_CAPTURE, planProductPictures, type PictureSlot } from "../src/lib/product-pictures";
import {
  ANATOMY_STILL_VIEW,
  anatomyDotsPath,
  anatomyStillPath,
  SHOWCASE_STILL_MAX_BYTES,
  TURN_STILL_THETAS,
  turnStillPath,
  type AnatomyDots,
} from "../src/lib/showcase-stills";
import { productParts } from "../src/lib/three/product-parts";

const KINDS = ["products", "og", "editorial", "turn", "anatomy"] as const;
type Kind = (typeof KINDS)[number];

/**
 * Families whose model is still a placeholder volume: they get no photography unless
 * --all-families is passed. Every family is modelled now; list a family here while it is not.
 */
const PLACEHOLDER_FAMILIES: ReadonlySet<string> = new Set<string>();
const FIRST_VISIT_TIMEOUT_MS = 180_000;
const RENDER_TIMEOUT_MS = 90_000;
/** Families whose layers come apart (the over-ear cups); v1 draws no earbuds anatomy. */
const ANATOMY_FAMILIES: ReadonlySet<string> = new Set(["over-ear"]);
/** Encoder qualities tried, best first, until a showcase still fits SHOWCASE_STILL_MAX_BYTES. */
const BUDGET_QUALITIES = [CUTOUT_CAPTURE.quality, 0.88, 0.84, 0.8, 0.76, 0.72] as const;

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
  /** Largest file allowed: the quality steps down (BUDGET_QUALITIES) until the still fits. */
  maxBytes?: number;
  /** Where to write the positions of the input's parts (an anatomy still's dots file). */
  dotsFile?: string;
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

/** One turn's stills: the showcase colour (or --colors), at every angle but θ 0 (the hero cut-out). */
function turnJobs(products: readonly SeedProduct[], options: Options): RenderJob[] {
  const product = products.find((candidate) => candidate.slug === SHOWCASE.turn.slug);
  if (!product) return [];
  const descriptor = buildModelDescriptor(product);
  const colorKeys = options.colors ? product.colorways.map((colorway) => colorway.key).filter((key) => options.colors?.has(key)) : [SHOWCASE.turn.colorKey];
  return colorKeys.flatMap((colorKey) =>
    TURN_STILL_THETAS.filter((theta) => theta !== 0).map((theta): RenderJob => {
      // The elevation the live turn holds at this angle, from the same curve the scroll drives.
      const { elevation } = sampleTurn(progressForTheta(theta, TURN_STOPS), TURN_STOPS);
      const input = productRenderInputSchema.parse({
        descriptor,
        colorKey,
        view: "hero",
        dimensions: product.dimensions,
        ...PRODUCT_IMAGE_SIZE,
        turn: { theta, elevation },
      });
      return {
        label: `${product.slug} ${colorKey} turn ${theta}`,
        route: "/render/product",
        input,
        width: input.width,
        height: input.height,
        file: path.join(options.outDir, turnStillPath(product.slug, colorKey, theta)),
        capture: CUTOUT_CAPTURE,
        maxBytes: SHOWCASE_STILL_MAX_BYTES,
      };
    }),
  );
}

/** The colours an anatomy still is drawn in: the product's default, and the showcase's own colour. */
function anatomyColors(product: SeedProduct, options: Options): string[] {
  const keys = new Set<string>();
  const defaultKey = product.colorways[0]?.key;
  if (defaultKey) keys.add(defaultKey);
  if (product.slug === SHOWCASE.anatomy.slug) keys.add(SHOWCASE.anatomy.colorKey);
  return [...keys].filter((colorKey) => !options.colors || options.colors.has(colorKey));
}

function anatomyJobs(products: readonly SeedProduct[], options: Options): RenderJob[] {
  return products
    .filter((product) => ANATOMY_FAMILIES.has(product.model.family))
    .flatMap((product) => {
      const descriptor = buildModelDescriptor(product);
      const parts = productParts({ family: product.model.family, specs: product.specs, materials: product.materials });
      return anatomyColors(product, options).map((colorKey): RenderJob => {
        const { view, azimuth, elevation, explode } = ANATOMY_STILL_VIEW;
        const input = productRenderInputSchema.parse({
          descriptor,
          colorKey,
          view,
          dimensions: product.dimensions,
          ...PRODUCT_IMAGE_SIZE,
          azimuth,
          elevation,
          explode,
          anchors: parts.map((entry) => entry.part),
        });
        return {
          label: `${product.slug} ${colorKey} anatomy`,
          route: "/render/product",
          input,
          width: input.width,
          height: input.height,
          file: path.join(options.outDir, anatomyStillPath(product.slug, colorKey)),
          capture: CUTOUT_CAPTURE,
          maxBytes: SHOWCASE_STILL_MAX_BYTES,
          dotsFile: path.join(options.outDir, anatomyDotsPath(product.slug, colorKey)),
        };
      });
    });
}

function planJobs(options: Options): RenderJob[] {
  const products = SEED_PRODUCTS.filter(
    (product) => (options.allFamilies || !PLACEHOLDER_FAMILIES.has(product.model.family)) && (!options.only || options.only.has(product.slug)),
  );
  return [
    ...(options.kinds.has("products") ? products.flatMap((product) => productJobs(product, options)) : []),
    ...(options.kinds.has("og") ? products.flatMap((product) => socialJob(product, options)) : []),
    ...(options.kinds.has("editorial") ? editorialJobs(options) : []),
    ...(options.kinds.has("turn") ? turnJobs(products, options) : []),
    ...(options.kinds.has("anatomy") ? anatomyJobs(products, options) : []),
  ];
}

async function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  );
}

async function encodeStill(page: Page, capture: RenderCaptureOptions): Promise<Buffer> {
  const dataUrl = await page.evaluate((options) => {
    const run = window.__RENDER_CAPTURE__;
    if (!run) throw new Error("The render page did not register a capture function");
    return run(options);
  }, capture);
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}

interface EncodedStill {
  bytes: Buffer;
  quality: number;
}

/** The still at the job's quality, or at the best lower quality that fits its byte budget. */
async function encodeWithinBudget(page: Page, job: RenderJob): Promise<EncodedStill> {
  const { maxBytes } = job;
  if (maxBytes === undefined) return { bytes: await encodeStill(page, job.capture), quality: job.capture.quality };
  let smallest = Infinity;
  for (const quality of BUDGET_QUALITIES.filter((candidate) => candidate <= job.capture.quality)) {
    const bytes = await encodeStill(page, { ...job.capture, quality });
    if (bytes.length <= maxBytes) return { bytes, quality };
    smallest = Math.min(smallest, bytes.length);
  }
  throw new Error(`No quality keeps the still under ${maxBytes} bytes (smallest ${smallest})`);
}

/** Positions of the parts that fall on the picture, as the dots file stores them. */
async function readDots(page: Page, job: RenderJob): Promise<AnatomyDots> {
  const anchors = await page.evaluate(() => window.__RENDER_ANCHORS__ ?? []);
  const isOnPicture = (anchor: RenderAnchor) => anchor.x >= 0 && anchor.x <= 100 && anchor.y >= 0 && anchor.y <= 100;
  const { azimuth = 0, elevation = 0, explode = 0 } = job.input as { azimuth?: number; elevation?: number; explode?: number };
  return { azimuth, elevation, explode, dots: anchors.filter(isOnPicture).map(({ part, x, y }) => ({ part, x, y })) };
}

/** Renders and writes one job; returns a note for the log when the quality had to step down. */
async function renderJob(page: Page, job: RenderJob, options: Options, timeout: number): Promise<string> {
  await page.setViewportSize({ width: job.width, height: job.height });
  const url = `${options.baseUrl}${job.route}?${RENDER_INPUT_PARAM}=${encodeRenderInput(job.input)}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout });
  await page.waitForFunction(() => window.__RENDER_STATE__ === "ready" || window.__RENDER_STATE__ === "error", undefined, { timeout });
  const failure = await page.evaluate(() => (window.__RENDER_STATE__ === "error" ? (window.__RENDER_ERROR__ ?? "unknown error") : null));
  if (failure) throw new Error(failure);
  const { bytes, quality } = await encodeWithinBudget(page, job);
  const dots = job.dotsFile ? await readDots(page, job) : null;
  await mkdir(path.dirname(job.file), { recursive: true });
  await writeFile(job.file, bytes);
  if (job.dotsFile && dots) await writeFile(job.dotsFile, `${JSON.stringify(dots, null, 2)}\n`);
  return quality === job.capture.quality ? "" : `, quality ${quality} to fit ${job.maxBytes} bytes`;
}

async function assertServer(baseUrl: string) {
  const response = await fetch(`${baseUrl}/api/health`).catch(() => null);
  if (!response?.ok) throw new Error(`No dev server at ${baseUrl}. Start it with "npm run dev" and run this again.`);
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const planned = planJobs(options);
  const jobs: RenderJob[] = [];
  for (const job of planned) {
    const isDone = (await exists(job.file)) && (!job.dotsFile || (await exists(job.dotsFile)));
    if (options.force || !isDone) jobs.push(job);
  }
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
        const note = await renderJob(page, job, options, index === 0 ? FIRST_VISIT_TIMEOUT_MS : RENDER_TIMEOUT_MS);
        console.log(`[${index + 1}/${jobs.length}] ${job.label} -> ${path.relative(process.cwd(), job.file)} (${Date.now() - started} ms${note})`);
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
