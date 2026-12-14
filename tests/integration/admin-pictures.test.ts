import { createHash } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { NextRequest } from "next/server";

import { addVariantAction, createProductAction, savePicturesAction, saveProductAction } from "@/actions/admin/catalog";
import { POST as uploadPictureRoute } from "@/app/api/admin/products/[productId]/pictures/route";
import { GET as mediaRoute } from "@/app/media/products/[productId]/[file]/route";
import { moneyInputValue } from "@/components/admin/catalog/labels";
import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PICTURE_MAX_BYTES } from "@/lib/product-pictures";
import { getAdminProductSheet, type AdminProductSheet } from "@/server/admin";
import { CacheTags } from "@/server/cache-tags";
import { getProductBySlug } from "@/server/catalog";
import { IDLE_FORM_STATE } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { jpeg, publicFile, RENDERED, webpExtended } from "../support/picture-files";
import { createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";
import { asAccount, createStaff, destroyStaff, everythingBut, exactly, grantOwner } from "./support/staff";

/**
 * Pictures rendered in the admin: the upload route, saving a set, the media route that serves it and
 * the store reading it; and the 3D model the sheet edits, which decides when they are out of date.
 * The browser's renderer is the e2e suite's: here the "rendered" files are the asset pipeline's.
 */

const ORIGIN = "http://localhost:3000";
const HOST = "localhost:3000";
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "cpicturesunknown00000000000";
const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
const COLORWAY = { body: "#333333", accent: "#a9acb0", soft: "#2e2e30" };

/** Cut-outs the asset pipeline rendered, one per slot of a set, so every slot gets its own file. */
const CUTOUT_FILES = [
  "/images/products/calder-can/moss-hero.webp",
  "/images/products/calder-can/moss-angle.webp",
  "/images/products/calder-can/moss-side.webp",
  "/images/products/calder-can/moss-detail.webp",
  "/images/products/calder-can/clay-hero.webp",
  "/images/products/calder-can/clay-angle.webp",
  "/images/products/calder-can/ink-hero.webp",
  "/images/products/calder-can/ink-angle.webp",
  "/images/products/calder-can/stone-hero.webp",
  "/images/products/calder-can/stone-angle.webp",
];

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

interface UploadOptions {
  type?: string | null;
  origin?: string | null;
  contentLength?: number;
}

function uploadRequest(productId: string, body: Uint8Array<ArrayBuffer>, options: UploadOptions = {}): NextRequest {
  const headers = new Headers({ "x-forwarded-host": HOST });
  if (options.type !== null) headers.set("content-type", options.type ?? "image/webp");
  if (options.origin !== null) headers.set("origin", options.origin ?? ORIGIN);
  if (options.contentLength !== undefined) headers.set("content-length", String(options.contentLength));
  return new NextRequest(`${ORIGIN}/api/admin/products/${productId}/pictures`, { method: "POST", headers, body });
}

function mediaRequest(url: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`${ORIGIN}${url}`, { headers });
}

/** The product id and file name of a media URL, as the route reads them. */
function mediaParams(url: string): { productId: string; file: string } {
  const [productId = "", file = ""] = url.replace("/media/products/", "").split("/");
  return { productId, file };
}

function getMedia(url: string, headers: Record<string, string> = {}): Promise<Response> {
  return mediaRoute(mediaRequest(url, headers), { params: Promise.resolve(mediaParams(url)) });
}

function tagUpdates(): unknown[] {
  return cacheCalls.filter((call) => call.fn === "updateTag").map((call) => call.args[0]);
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

/** The sheet as the browser posts it, its 3D model fields included. */
function sheetForm(sheet: AdminProductSheet, changes: Record<string, string> = {}): FormData {
  const data = form({
    name: sheet.name,
    slug: sheet.slug,
    tagline: sheet.tagline,
    description: sheet.description,
    materials: sheet.materials,
    dimensions: sheet.dimensions,
    weightGrams: sheet.weightGrams === null ? "" : String(sheet.weightGrams),
    brandId: sheet.brandId,
    categoryId: sheet.categoryId,
    status: sheet.status,
    badge: sheet.badge ?? "",
    basePrice: moneyInputValue(sheet.basePrice),
    compareAtPrice: moneyInputValue(sheet.compareAtPrice),
    tags: sheet.tags.join(", "),
    highlights: sheet.highlights.join("\n"),
    defaultVariantId: sheet.variants.find((variant) => variant.isDefault)?.id ?? "",
    seoTitle: sheet.seoTitle ?? "",
    seoDescription: sheet.seoDescription ?? "",
  });
  if (sheet.model?.kind === "procedural") {
    data.set("family", sheet.model.family);
    for (const [name, value] of Object.entries(sheet.model.params)) {
      if (typeof value !== "boolean") data.set(`params.${name}`, String(value));
      else if (value) data.set(`params.${name}`, "on");
    }
  }
  for (const [name, value] of Object.entries(changes)) {
    if (value === "") data.delete(name);
    else data.set(name, value);
  }
  for (const variant of sheet.variants) {
    data.append("variants.id", variant.id);
    data.append("variants.sku", variant.sku);
    data.append("variants.price", moneyInputValue(variant.price));
    data.append("variants.compareAtPrice", moneyInputValue(variant.compareAtPrice));
    data.append("variants.stock", String(variant.stock));
    data.append("variants.stockWas", String(variant.stock));
  }
  return data;
}

describe.skipIf(!hasSeededDatabase)("admin pictures", () => {
  let fixture: CommerceFixture;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();
  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);

  /** Two colours (graphite, the default, and sand), on sale, drawn as an over-ear headphone. */
  const productId = () => fixture.products.plenty.id;

  async function readSheet(id = productId()): Promise<AdminProductSheet> {
    const sheet = await asAdmin(() => getAdminProductSheet(id));
    if (!sheet) throw new Error(`No sheet for ${id}`);
    return sheet;
  }

  async function upload(bytes: Uint8Array<ArrayBuffer>, type: string, id = productId()): Promise<Response> {
    return asAdmin(() => uploadPictureRoute(uploadRequest(id, bytes, { type }), { params: Promise.resolve({ productId: id }) }));
  }

  /** Uploads a file for every slot of the sheet's plan (cut-outs from `files`, in turn) and returns the set to save. */
  async function uploadSet(sheet: AdminProductSheet, files: readonly string[]) {
    const pictures: Array<{ slot: string; sha256: string }> = [];
    let next = 0;
    for (const slot of sheet.pictures.slots) {
      const isSocial = slot.kind === "social";
      const bytes = publicFile(isSocial ? RENDERED.social : (files[next++ % files.length] ?? RENDERED.cutout));
      const response = await upload(bytes, isSocial ? "image/jpeg" : "image/webp");
      expect(response.status).toBe(201);
      pictures.push({ slot: slot.id, sha256: sha256(bytes) });
    }
    return { fingerprint: sheet.pictures.fingerprint ?? "", pictures };
  }

  beforeAll(async () => {
    fixture = await createCommerceFixture();
    await db.product.update({
      where: { id: productId() },
      data: { model3d: { kind: "procedural", family: "over-ear", params: {}, colorways: { graphite: COLORWAY, sand: COLORWAY } } },
    });
    const admin = await fixture.createCustomer("pictures-admin");
    await grantOwner(admin.id);
    const customer = await fixture.createCustomer("pictures-customer");
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    await destroyStaff();
    await db.product.deleteMany({ where: { slug: { startsWith: `itest-${fixture.run}` } } });
    // Removes the users, the orders, the fixture products (their pictures with them), brand and category.
    await fixture.destroy();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  // ───────────────────────────── Upload route ─────────────────────────────

  describe("upload route", () => {
    const post = (run: <T>(work: () => Promise<T>) => Promise<T>, request: NextRequest, id = productId()) =>
      run(() => uploadPictureRoute(request, { params: Promise.resolve({ productId: id }) }));

    it("answers 404 to a visitor and a customer, and stores nothing", async () => {
      const bytes = publicFile(RENDERED.cutout);
      for (const run of [signedOut, asCustomer]) {
        const response = await post(run, uploadRequest(productId(), bytes));
        expect(response.status).toBe(404);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(await response.text()).toBe("Not found");
      }
      expect(await db.productMedia.count({ where: { productId: productId() } })).toBe(0);
    });

    it("refuses another site, another type, an oversized body and a file that is not what it says", async () => {
      const cutout = publicFile(RENDERED.cutout);
      const crossSite = await post(asAdmin, uploadRequest(productId(), cutout, { origin: "https://elsewhere.example" }));
      expect(crossSite.status).toBe(403);
      const png = await post(asAdmin, uploadRequest(productId(), cutout, { type: "image/png" }));
      expect(png.status).toBe(415);
      const untyped = await post(asAdmin, uploadRequest(productId(), cutout, { type: null }));
      expect(untyped.status).toBe(415);
      const declaredTooLarge = await post(asAdmin, uploadRequest(productId(), cutout, { contentLength: PICTURE_MAX_BYTES + 1 }));
      expect(declaredTooLarge.status).toBe(413);
      const tooLarge = await post(asAdmin, uploadRequest(productId(), new Uint8Array(PICTURE_MAX_BYTES + 1)));
      expect(tooLarge.status).toBe(413);

      const wrongType = await post(asAdmin, uploadRequest(productId(), cutout, { type: "image/jpeg" }));
      expect(wrongType.status).toBe(422);
      expect(await wrongType.json()).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      const noAlpha = await post(asAdmin, uploadRequest(productId(), webpExtended(1600, 1600, false)));
      expect(noAlpha.status).toBe(422);
      const smallCard = await post(asAdmin, uploadRequest(productId(), jpeg(600, 315), { type: "image/jpeg" }));
      expect(smallCard.status).toBe(422);
      expect(await db.productMedia.count({ where: { productId: productId() } })).toBe(0);
    });

    it("answers 404 for a product that does not exist", async () => {
      const response = await post(asAdmin, uploadRequest(UNKNOWN_ID, publicFile(RENDERED.cutout)), UNKNOWN_ID);
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    });

    it("keeps a rendered picture under its content hash, once however often it is sent", async () => {
      const bytes = publicFile(RENDERED.cutout);
      const first = await upload(bytes, "image/webp");
      expect(first.status).toBe(201);
      expect(first.headers.get("cache-control")).toBe("private, no-store");
      expect(await first.json()).toEqual({ ok: true, data: { sha256: sha256(bytes), byteSize: bytes.length } });
      const again = await upload(bytes, "image/webp");
      expect(again.status).toBe(201);
      const stored = await db.productMedia.findMany({ where: { productId: productId() } });
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({ sha256: sha256(bytes), contentType: "image/webp", width: 1600, height: 1600, byteSize: bytes.length });
      // Kept, but not shown: the product's pictures change only when a set is saved.
      expect(await db.productImage.count({ where: { productId: productId() } })).toBe(0);
    });

    it("answers 404 to staff without the pictures key before any other check, and checks the rest in order", async () => {
      const params = { params: Promise.resolve({ productId: productId() }) };
      const oversized = () => new Uint8Array(PICTURE_MAX_BYTES + 1);
      // Every later check would refuse this request too: another site, another type, past the size limit.
      const hostile = () => uploadRequest(productId(), oversized(), { origin: "https://elsewhere.example", type: "image/png" });
      const stored = await db.productMedia.count({ where: { productId: productId() } });
      const refused = [
        await createStaff(everythingBut("products.pictures")),
        await createStaff(exactly("products.pictures"), { disabled: true }),
        await createStaff(exactly("products.pictures"), { mustChangePassword: true }),
      ];
      for (const account of refused) {
        const response = await asAccount(account, () => uploadPictureRoute(hostile(), params));
        expect(response.status).toBe(404);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(await response.text()).toBe("Not found");
      }

      const allowed = await createStaff(exactly("products.pictures"));
      const post = (request: NextRequest) => asAccount(allowed, () => uploadPictureRoute(request, params));
      expect((await post(hostile())).status).toBe(403);
      expect((await post(uploadRequest(productId(), oversized(), { type: "image/png" }))).status).toBe(415);
      expect((await post(uploadRequest(productId(), oversized()))).status).toBe(413);
      expect(await db.productMedia.count({ where: { productId: productId() } })).toBe(stored);
      expect((await post(uploadRequest(productId(), publicFile(RENDERED.cutout)))).status).toBe(201);
    });
  });

  // ───────────────────────────── Saving a set ─────────────────────────────

  describe("saving a set", () => {
    it("plans every view of the default colour, two of the other, and the social card", async () => {
      const sheet = await readSheet();
      expect(sheet.pictures.state).toBe("none");
      expect(sheet.pictures.slots.map((slot) => slot.id)).toEqual([
        "graphite-hero",
        "graphite-angle",
        "graphite-side",
        "graphite-detail",
        "sand-hero",
        "sand-angle",
        "social",
      ]);
      expect(sheet.pictures.missingColorNames).toEqual(["graphite", "sand"]);
    });

    it("refuses a set drawn from another plan, one missing a slot, and files that do not fit their slots", async () => {
      const sheet = await readSheet();
      const set = await uploadSet(sheet, CUTOUT_FILES);
      const save = (input: unknown) => asAdmin(() => savePicturesAction(productId(), input));

      expect(await save({ ...set, fingerprint: "0".repeat(64) })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      expect(await save({ ...set, pictures: set.pictures.slice(1) })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      const doubled = [...set.pictures.slice(0, -1), { ...set.pictures[0], slot: set.pictures[0]?.slot ?? "" }];
      expect(await save({ ...set, pictures: doubled })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      const social = set.pictures.at(-1)?.sha256 ?? "";
      const swapped = set.pictures.map((picture, index) => (index === 0 ? { ...picture, sha256: social } : picture));
      expect(await save({ ...set, pictures: swapped })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      const unknown = set.pictures.map((picture, index) => (index === 0 ? { ...picture, sha256: "f".repeat(64) } : picture));
      expect(await save({ ...set, pictures: unknown })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      expect(await save({ fingerprint: "not a hash", pictures: [] })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      expect(await db.productImage.count({ where: { productId: productId() } })).toBe(0);
      expect(tagUpdates()).toEqual([]);
    });

    it("refuses a customer, and staff without the pictures key", async () => {
      const sheet = await readSheet();
      const input = { fingerprint: sheet.pictures.fingerprint, pictures: [] };
      await expect(asCustomer(() => savePicturesAction(productId(), input))).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
      const editor = await createStaff(everythingBut("products.pictures"));
      expect(await asAccount(editor, () => savePicturesAction(productId(), input))).toMatchObject({
        ok: false,
        error: { code: "FORBIDDEN" },
      });
    });

    it("saves a set: the product's pictures, its social card, and the store shows them", async () => {
      const sheet = await readSheet();
      const set = await uploadSet(sheet, CUTOUT_FILES);
      const result = await asAdmin(() => savePicturesAction(productId(), set));
      expect(result).toEqual({
        ok: true,
        data: { count: 7 },
        message: `7 pictures of ${fixture.products.plenty.name} are saved. The store shows them now.`,
      });
      expect(tagUpdates()).toEqual(expect.arrayContaining([CacheTags.products, CacheTags.product(fixture.products.plenty.slug)]));
      expect(cacheCalls.some((call) => call.fn === "refresh")).toBe(true);

      const saved = await readSheet();
      expect(saved.pictures.state).toBe("current");
      expect(saved.pictures.missingColorNames).toEqual([]);
      for (const slot of saved.pictures.slots) {
        const hash = set.pictures.find((picture) => picture.slot === slot.id)?.sha256;
        expect(slot.currentUrl).toBe(
          slot.kind === "social"
            ? `/media/products/${productId()}/social.${hash}.jpg`
            : `/media/products/${productId()}/${slot.id}.${hash}.webp`,
        );
      }

      const product = await getProductBySlug(fixture.products.plenty.slug);
      expect(product?.socialImageUrl).toBe(`/media/products/${productId()}/social.${set.pictures.at(-1)?.sha256}.jpg`);
      expect(product?.images.map((image) => [image.colorKey, image.alt])).toEqual([
        ["graphite", `${fixture.products.plenty.name} in graphite, front view`],
        ["graphite", `${fixture.products.plenty.name} in graphite, three-quarter view`],
        ["graphite", `${fixture.products.plenty.name} in graphite, side view`],
        ["graphite", `${fixture.products.plenty.name} in graphite, detail`],
        ["sand", `${fixture.products.plenty.name} in sand, front view`],
        ["sand", `${fixture.products.plenty.name} in sand, three-quarter view`],
      ]);
      expect(product?.image?.url).toBe(saved.pictures.slots[0]?.currentUrl);
      expect(product?.colors.map((color) => color.imageUrl)).toEqual([saved.pictures.slots[0]?.currentUrl, saved.pictures.slots[4]?.currentUrl]);
    });

    it("refuses a set that points at files uploaded for another product", async () => {
      const other = fixture.products.scarce.id;
      await db.product.update({
        where: { id: other },
        data: { model3d: { kind: "procedural", family: "earbuds", params: {}, colorways: { graphite: COLORWAY } } },
      });
      const sheet = await readSheet(other);
      const mine = await readSheet();
      const borrowed = sheet.pictures.slots.map((slot) => ({
        slot: slot.id,
        sha256: (mine.pictures.slots.find((candidate) => candidate.kind === slot.kind)?.currentUrl ?? "").split(".").at(-2) ?? "",
      }));
      const result = await asAdmin(() => savePicturesAction(other, { fingerprint: sheet.pictures.fingerprint, pictures: borrowed }));
      expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    });
  });

  // ───────────────────────────── Media route ─────────────────────────────

  describe("media route", () => {
    it("serves a saved picture for a year, as immutable, with its hash as entity tag", async () => {
      const sheet = await readSheet();
      for (const slot of [sheet.pictures.slots[0], sheet.pictures.slots.at(-1)]) {
        const url = slot?.currentUrl ?? "";
        const response = await getMedia(url);
        expect(response.status).toBe(200);
        const hash = url.split(".").at(-2);
        expect(response.headers.get("content-type")).toBe(slot?.kind === "social" ? "image/jpeg" : "image/webp");
        expect(response.headers.get("cache-control")).toBe(IMMUTABLE_CACHE);
        expect(response.headers.get("etag")).toBe(`"${hash}"`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        expect(response.headers.get("content-length")).toBe(String(bytes.length));
        expect(sha256(bytes)).toBe(hash);
      }
    });

    it("answers 304 to a browser that holds the file, without reading it", async () => {
      const url = (await readSheet()).pictures.slots[0]?.currentUrl ?? "";
      const hash = url.split(".").at(-2);
      const response = await getMedia(url, { "if-none-match": `W/"x", "${hash}"` });
      expect(response.status).toBe(304);
      expect(response.headers.get("etag")).toBe(`"${hash}"`);
      expect(await response.text()).toBe("");
    });

    it("answers a bare, uncached 404 for a file it does not hold or a name it does not know", async () => {
      const url = (await readSheet()).pictures.slots[0]?.currentUrl ?? "";
      const hash = url.split(".").at(-2) ?? "";
      const misses = [
        url.replace(/\.webp$/, ".jpg"),
        url.replace(hash, "e".repeat(64)),
        url.replace(productId(), fixture.products.scarce.id),
        url.replace(productId(), "not-an-id"),
        `/media/products/${productId()}/graphite-hero.webp`,
        `/media/products/${productId()}/graphite-hero.${hash.toUpperCase()}.webp`,
      ];
      for (const miss of misses) {
        const response = await getMedia(miss);
        expect(response.status, miss).toBe(404);
        expect(response.headers.get("cache-control")).toBe("no-store");
      }
    });
  });

  // ───────────────────────────── The 3D model ─────────────────────────────

  describe("3D model", () => {
    it("changes the family and shape from the sheet: the palettes stay, the pictures go out of date", async () => {
      const sheet = await readSheet();
      const state = await asAdmin(() =>
        saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, { family: "earbuds", "params.style": "sport-hook" })),
      );
      expect(state).toMatchObject({ status: "success", message: expect.stringContaining("Its pictures no longer match it: render them again.") });
      const product = await db.product.findUniqueOrThrow({ where: { id: productId() }, select: { model3d: true } });
      expect(product.model3d).toMatchObject({
        kind: "procedural",
        family: "earbuds",
        params: { style: "sport-hook", caseShape: "pebble", caseOpen: false },
        colorways: { graphite: COLORWAY, sand: COLORWAY },
      });
      const after = await readSheet();
      expect(after.pictures.state).toBe("stale");
      expect(after.model).toMatchObject({ kind: "procedural", family: "earbuds", familyLabel: expect.any(String) });
      // The store keeps showing the saved pictures until new ones are saved.
      const shown = await getProductBySlug(fixture.products.plenty.slug);
      expect(shown?.images).toHaveLength(6);
      // A set drawn before the change cannot be saved over it.
      const old = { fingerprint: sheet.pictures.fingerprint, pictures: sheet.pictures.slots.map((slot) => ({ slot: slot.id, sha256: slot.currentUrl?.split(".").at(-2) ?? "" })) };
      expect(await asAdmin(() => savePicturesAction(productId(), old))).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    });

    it("leaves the model alone when only the copy changes, and refuses a shape the family does not offer", async () => {
      const sheet = await readSheet();
      const copy = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, { tagline: "Another line" })));
      expect(copy).toMatchObject({ status: "success" });
      expect(copy.message).not.toContain("render them again");
      expect((await readSheet()).pictures.fingerprint).toBe(sheet.pictures.fingerprint);

      const wrong = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, { "params.style": "teardrop" })));
      expect(wrong).toMatchObject({ status: "error", fieldErrors: { "params.style": ["Choose one of the listed options"] } });
    });

    it("renders again: the new set replaces the old, whose files go, except one an order shows", async () => {
      const sheet = await readSheet();
      const oldHashes = new Set((await db.productMedia.findMany({ where: { productId: productId() }, select: { sha256: true } })).map((file) => file.sha256));
      const oldHero = sheet.pictures.slots[0]?.currentUrl ?? "";
      await db.order.create({
        data: {
          number: `IT-${fixture.run}-PIC`.toUpperCase(),
          email: fixture.email("pictures-buyer"),
          subtotal: 20_000,
          shippingTotal: 0,
          taxTotal: 0,
          grandTotal: 20_000,
          shippingMethodName: "Ground",
          shippingAddress: {},
          billingAddress: {},
          items: {
            create: {
              productId: productId(),
              productSlug: sheet.slug,
              productName: sheet.name,
              variantName: "graphite",
              sku: sheet.variants[0]?.sku ?? "",
              imageUrl: oldHero,
              unitPrice: 20_000,
              quantity: 1,
              lineTotal: 20_000,
            },
          },
        },
      });

      const set = await uploadSet(sheet, [...CUTOUT_FILES].reverse());
      const result = await asAdmin(() => savePicturesAction(productId(), set));
      expect(result).toMatchObject({ ok: true, data: { count: 7 } });
      expect((await readSheet()).pictures.state).toBe("current");

      const kept = new Set((await db.productMedia.findMany({ where: { productId: productId() }, select: { sha256: true } })).map((file) => file.sha256));
      const newHashes = new Set(set.pictures.map((picture) => picture.sha256));
      const oldHeroHash = oldHero.split(".").at(-2) ?? "";
      expect(kept).toEqual(new Set([...newHashes, oldHeroHash]));
      expect([...oldHashes].filter((hash) => !newHashes.has(hash) && hash !== oldHeroHash).every((hash) => !kept.has(hash))).toBe(true);
      // The order's picture still loads.
      expect((await getMedia(oldHero)).status).toBe(200);
      expect(await db.productImage.count({ where: { productId: productId() } })).toBe(6);
    });

    it("takes two saves sent at once in turn: one set replaces the pictures whole, the other is refused", async () => {
      const sheet = await readSheet();
      // Each set has files the other does not use, so whichever is saved first deletes some of the other's.
      const sets = [await uploadSet(sheet, CUTOUT_FILES), await uploadSet(sheet, CUTOUT_FILES.slice(4))];
      const results = await Promise.all(sets.map((set) => asAdmin(() => savePicturesAction(productId(), set))));

      const winner = results.findIndex((result) => result.ok);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results[1 - winner]).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      const images = await db.productImage.findMany({ where: { productId: productId() }, select: { url: true } });
      const files = new Set((await db.productMedia.findMany({ where: { productId: productId() }, select: { sha256: true } })).map((file) => file.sha256));
      const hashOf = (url: string) => url.split(".").at(-2) ?? "";
      expect(images.map((image) => hashOf(image.url)).sort()).toEqual(
        sets[winner]?.pictures.filter((picture) => picture.slot !== "social").map((picture) => picture.sha256).sort(),
      );
      expect(images.every((image) => files.has(hashOf(image.url)))).toBe(true);
      expect((await readSheet()).pictures.state).toBe("current");
    });

    it("refuses a set when a sheet edit changes what it was drawn from while the save waits", async () => {
      const sheet = await readSheet();
      const set = await uploadSet(sheet, CUTOUT_FILES);
      const { model3d } = await db.product.findUniqueOrThrow({ where: { id: productId() }, select: { model3d: true } });
      // A sheet edit is inside its transaction: it has changed the 3D model but not committed yet.
      let release = (): void => {};
      let isHolding = false;
      const editing = db.$transaction(
        async (tx) => {
          await tx.product.update({
            where: { id: productId() },
            data: { model3d: { kind: "procedural", family: "earbuds", params: {}, colorways: { graphite: COLORWAY, sand: COLORWAY } } },
          });
          isHolding = true;
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        },
        { timeout: 20_000 },
      );
      while (!isHolding) await new Promise((resolve) => setTimeout(resolve, 10));

      const saving = asAdmin(() => savePicturesAction(productId(), set));
      await new Promise((resolve) => setTimeout(resolve, 500));
      release();
      await editing;

      expect(await saving).toMatchObject({ ok: false, error: { code: "CONFLICT", message: expect.stringContaining("changed while its pictures were rendering") } });
      expect((await readSheet()).pictures.state).toBe("stale");
      await db.product.update({ where: { id: productId() }, data: { model3d: model3d as Prisma.InputJsonValue } });
      expect((await readSheet()).pictures.state).toBe("current");
    });

    it("asks for a render when a variant adds a colour the pictures do not show", async () => {
      const state = await asAdmin(() =>
        addVariantAction(
          productId(),
          IDLE_FORM_STATE,
          form({ colorKey: "stone", finish: "", size: "", sku: `ITEST-${fixture.run}-PLENTY-STONE`, price: "", stock: "2" }),
        ),
      );
      expect(state).toMatchObject({ status: "success", message: expect.stringMatching(/Render its pictures again to draw it in .+\.$/) });
      const sheet = await readSheet();
      expect(sheet.pictures.state).toBe("stale");
      expect(sheet.pictures.slots.filter((slot) => slot.colorKey === "stone").map((slot) => slot.currentUrl)).toEqual([null, null]);
    });

    it("creates a product with the chosen shape, and says which field is wrong", async () => {
      const brand = await db.product.findUniqueOrThrow({ where: { id: productId() }, select: { brandId: true, categoryId: true } });
      const fields = {
        name: `Itest ${fixture.run} Shaped`,
        slug: `itest-${fixture.run}-shaped`,
        brandId: brand.brandId,
        categoryId: brand.categoryId,
        family: "turntable",
        "params.plinth": "rounded",
        "params.dustCover": "on",
        basePrice: "499",
        colorKey: "walnut",
        sku: `ITEST-${fixture.run}-SHAPED-WAL`,
        stock: "1",
      };
      const wrong = await asAdmin(() => createProductAction(IDLE_FORM_STATE, form({ ...fields, "params.drive": "magnetic" })));
      expect(wrong).toMatchObject({ status: "error", fieldErrors: { "params.drive": ["Choose one of the listed options"] } });

      await expect(asAdmin(() => createProductAction(IDLE_FORM_STATE, form(fields)))).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;/),
      });
      const created = await db.product.findUniqueOrThrow({ where: { slug: fields.slug }, select: { id: true, status: true, model3d: true } });
      expect(created.status).toBe(ProductStatus.DRAFT);
      expect(created.model3d).toMatchObject({
        family: "turntable",
        params: { plinth: "rounded", dustCover: true, drive: "belt", record: false },
        colorways: { walnut: { accent: "#a9acb0", soft: "#2e2e30" } },
      });
      const sheet = await readSheet(created.id);
      expect(sheet.pictures).toMatchObject({ state: "none", missingColorNames: [expect.any(String)] });
      expect(sheet.pictures.slots).toHaveLength(5);
    });
  });
});
