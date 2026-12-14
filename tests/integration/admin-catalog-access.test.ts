import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import {
  addVariantAction,
  archiveProductAction,
  createProductAction,
  deleteCategoryAction,
  saveCategoryAction,
  savePicturesAction,
  saveProductAction,
  saveProductStockAction,
} from "@/actions/admin/catalog";
import { moneyInputValue } from "@/components/admin/catalog/labels";
import { OWNER_ROLE_ID } from "@/domain/access";
import { ProductStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { PRODUCT_LIST } from "@/lib/validation/admin/catalog";
import {
  addProductVariant,
  archiveProduct,
  deleteCategory,
  getAdminProductFormOptions,
  getAdminProductSheet,
  getProductListFilterOptions,
  listAdminCategories,
  listAdminProducts,
  SAVE_PRODUCT_REQUIREMENT,
  saveProductStock,
  type AdminProductSheet,
  type AdminVariantRow,
} from "@/server/admin/catalog";
import { CacheTags } from "@/server/cache-tags";
import type { PermissionRequirement } from "@/types/access";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectForbidden,
  expectNotFoundDigest,
  type StaffFixture,
} from "./support/staff";

/**
 * Who may do what in the admin catalogue: every action, write service and read refused to those
 * without its key and open to those with exactly it; the sheet each role is drawn; a save that writes
 * only the field groups the role holds, whatever the form posts; the stock form of a stock-only
 * role; and the status moves each key allows. The products are the commerce fixture's, made for
 * this run; the categories made here carry the run id and go afterwards.
 */

/** Well-formed, but no row has it. */
const UNKNOWN_ID = "ccatalogaccess0000000000000";
/** Colours of the seeded catalogue that no fixture product uses, so a variant can be added in them. */
const NEW_COLORS = { guard: "stone", forced: "walnut", priced: "stone" } as const;
const SIGN_IN_REDIRECT = /^NEXT_REDIRECT;(push|replace);\/account\/sign-in/;

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

type VariantFields = Partial<Record<"sku" | "price" | "compareAtPrice" | "stock" | "stockWas", string>>;

/** The sheet as the browser posts it, locked fields included, with some fields changed. */
function sheetForm(
  sheet: AdminProductSheet,
  changes: Record<string, string> = {},
  variantChanges: (variant: AdminVariantRow, index: number) => VariantFields = () => ({}),
): FormData {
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
    ...changes,
  });
  if (sheet.isFeatured) data.set("isFeatured", "on");
  for (const id of sheet.collectionIds) data.append("collectionIds", id);
  sheet.variants.forEach((variant, index) => {
    const fields = {
      sku: variant.sku,
      price: moneyInputValue(variant.price),
      compareAtPrice: moneyInputValue(variant.compareAtPrice),
      stock: String(variant.stock),
      stockWas: String(variant.stock),
      ...variantChanges(variant, index),
    };
    data.append("variants.id", variant.id);
    for (const [name, value] of Object.entries(fields)) data.append(`variants.${name}`, value);
  });
  return data;
}

interface StockRowFields {
  id: string;
  stock: number | string;
  stockWas: number | string;
}

/** The stock form as the browser posts it: one id, count and drawn count per variant. */
function stockForm(rows: readonly StockRowFields[]): FormData {
  const data = new FormData();
  for (const row of rows) {
    data.append("variants.id", row.id);
    data.append("variants.stock", String(row.stock));
    data.append("variants.stockWas", String(row.stockWas));
  }
  return data;
}

/** The units on the shelf of each variant, in the sheet's order. */
async function shelf(productId: string): Promise<number[]> {
  const variants = await db.productVariant.findMany({
    where: { productId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { inventory: { select: { quantity: true } } },
  });
  return variants.map((variant) => variant.inventory?.quantity ?? 0);
}

/** Everything a sheet save could change, as stored. */
function storedProduct(productId: string) {
  return db.product.findUniqueOrThrow({
    where: { id: productId },
    select: {
      name: true,
      tagline: true,
      basePrice: true,
      compareAtPrice: true,
      status: true,
      publishedAt: true,
      variants: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { sku: true, price: true, compareAtPrice: true, isDefault: true, inventory: { select: { quantity: true } } },
      },
    },
  });
}

function tagUpdates(): unknown[] {
  return cacheCalls.filter((call) => call.fn === "updateTag").map((call) => call.args[0]);
}

function refreshCount(): number {
  return cacheCalls.filter((call) => call.fn === "refresh").length;
}

function errorOf(state: FormState): Record<string, string[]> {
  expect(state.status).toBe("error");
  return state.fieldErrors ?? {};
}

/**
 * - action: a Server Action. Refused staff get FORBIDDEN (or the form's refusal) and a refresh of the
 *   page, no tag expiry.
 * - service: a write service. Refused staff get FORBIDDEN.
 * - read: a render service. Refused staff get not found, as a customer does.
 */
type GuardKind = "action" | "service" | "read";

interface GuardRow {
  name: string;
  kind: GuardKind;
  needs: PermissionRequirement;
  /** The call, on a real target where it has one, so a refusal that leaked would show in `state`. */
  run: () => Promise<unknown>;
  /** The call for the allowed try, when `run` would end in a redirect. */
  allowedRun?: () => Promise<unknown>;
  /** What the call would change, read before and after the refused try: it must read the same. */
  state?: () => Promise<unknown>;
}

describe.skipIf(!hasSeededDatabase)("admin catalogue access", () => {
  let fixture: CommerceFixture;
  let owner: StaffFixture;
  let customer: { id: string };
  let brandId = "";
  let categoryId = "";
  let doomedCategoryId = "";

  const run = () => fixture.run;
  const guardSlug = (label: string) => `itest-${run()}-guard-${label}`;

  async function readSheet(account: StaffFixture, productId: string): Promise<AdminProductSheet> {
    const sheet = await asAccount(account, () => getAdminProductSheet(productId));
    if (!sheet) throw new Error(`No sheet for ${productId}`);
    return sheet;
  }

  async function setStatus(productId: string, status: ProductStatus): Promise<void> {
    await db.product.update({ where: { id: productId }, data: { status } });
  }

  beforeAll(async () => {
    fixture = await createCommerceFixture();
    const plenty = await db.product.findUniqueOrThrow({
      where: { id: fixture.products.plenty.id },
      select: { brandId: true, categoryId: true },
    });
    brandId = plenty.brandId;
    categoryId = plenty.categoryId;
    owner = await createStaff(OWNER_ROLE_ID);
    customer = await fixture.createCustomer("catalog-access-customer");
    const doomed = await db.productCategory.create({
      data: { slug: guardSlug("doomed"), name: `Itest ${run()} doomed`, description: "Created by an integration test.", position: 92 },
      select: { id: true },
    });
    doomedCategoryId = doomed.id;
  });

  afterAll(async () => {
    await db.product.deleteMany({ where: { slug: { startsWith: `itest-${fixture.run}-guard` } } });
    await db.productCategory.deleteMany({ where: { slug: { startsWith: `itest-${fixture.run}-guard` } } });
    await destroyStaff();
    // Removes the customer, the fixture products (the variants added here with them), brand and category.
    await fixture.destroy();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  // ───────────────────────────── Guards ─────────────────────────────

  describe("guards", () => {
    const createFields = (changes: Record<string, string> = {}) => ({
      name: `Itest ${run()} Guard`,
      slug: guardSlug("new"),
      brandId,
      categoryId,
      family: "over-ear",
      basePrice: "249",
      colorKey: NEW_COLORS.forced,
      sku: `ITEST-${run()}-GUARD-NEW`.toUpperCase(),
      stock: "7",
      ...changes,
    });
    const categoryFields = () => ({
      categoryId: "",
      name: `Itest ${run()} Guard category`,
      slug: guardSlug("category"),
      description: "Created by an integration test.",
      position: "93",
      parentId: "",
      imageUrl: "",
    });
    const stockRows = async (productId: string, variantIds: readonly string[], change: number) => {
      const counts = await shelf(productId);
      return variantIds.map((id, index) => ({ id, stock: (counts[index] ?? 0) + change, stockWas: counts[index] ?? 0 }));
    };

    const rows: GuardRow[] = [
      {
        name: "createProductAction",
        kind: "action",
        needs: "products.create",
        run: () => createProductAction(IDLE_FORM_STATE, form(createFields())),
        // A slug another product uses: the service checks it, so the try gets past both guards without a redirect.
        allowedRun: () => createProductAction(IDLE_FORM_STATE, form(createFields({ slug: fixture.products.plenty.slug }))),
        state: () => db.product.count({ where: { slug: guardSlug("new") } }),
      },
      {
        name: "saveProductAction",
        kind: "action",
        needs: SAVE_PRODUCT_REQUIREMENT,
        run: async () => {
          const sheet = await readSheet(owner, fixture.products.plenty.id);
          const changes = { tagline: `Guarded ${Date.now()}`, basePrice: "180", status: ProductStatus.DRAFT };
          return saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, changes, () => ({ price: "150", stock: "3" })));
        },
        state: () => storedProduct(fixture.products.plenty.id),
      },
      {
        name: "saveProductStockAction",
        kind: "action",
        needs: "products.stock",
        run: async () => {
          const { id, variantIds } = fixture.products.sized;
          return saveProductStockAction(id, IDLE_FORM_STATE, stockForm(await stockRows(id, variantIds, 1)));
        },
        state: () => shelf(fixture.products.sized.id),
      },
      {
        name: "archiveProductAction",
        kind: "action",
        needs: "products.archive",
        run: () => archiveProductAction(fixture.products.soldOut.id),
        state: () => db.product.findUniqueOrThrow({ where: { id: fixture.products.soldOut.id }, select: { status: true } }),
      },
      {
        name: "addVariantAction",
        kind: "action",
        needs: "products.edit",
        run: () =>
          addVariantAction(
            fixture.products.scarce.id,
            IDLE_FORM_STATE,
            form({ colorKey: NEW_COLORS.guard, finish: "", size: "", sku: `ITEST-${run()}-GUARD-VARIANT`, price: "", stock: "0" }),
          ),
        state: () => db.productVariant.count({ where: { productId: fixture.products.scarce.id } }),
      },
      {
        name: "saveCategoryAction",
        kind: "action",
        needs: "categories.manage",
        run: () => saveCategoryAction(IDLE_FORM_STATE, form(categoryFields())),
        state: () => db.productCategory.count({ where: { slug: guardSlug("category") } }),
      },
      {
        name: "deleteCategoryAction",
        kind: "action",
        needs: "categories.manage",
        run: () => deleteCategoryAction(doomedCategoryId),
        state: () => db.productCategory.count({ where: { id: doomedCategoryId } }),
      },
      {
        name: "savePicturesAction",
        kind: "action",
        needs: "products.pictures",
        run: () => savePicturesAction(fixture.products.plenty.id, { fingerprint: "0".repeat(64), pictures: [] }),
        state: () => db.productImage.count({ where: { productId: fixture.products.plenty.id } }),
      },
      {
        name: "saveProductStock",
        kind: "service",
        needs: "products.stock",
        run: async () => {
          const { id, variantIds } = fixture.products.sized;
          return saveProductStock(id, await stockRows(id, variantIds, 0));
        },
        state: () => shelf(fixture.products.sized.id),
      },
      { name: "archiveProduct", kind: "service", needs: "products.archive", run: () => archiveProduct(UNKNOWN_ID) },
      {
        name: "addProductVariant",
        kind: "service",
        needs: "products.edit",
        run: () =>
          addProductVariant(UNKNOWN_ID, { colorKey: NEW_COLORS.guard, finish: null, size: null, sku: "ITEST-UNKNOWN", price: null, stock: 0 }),
      },
      { name: "deleteCategory", kind: "service", needs: "categories.manage", run: () => deleteCategory(UNKNOWN_ID) },
      { name: "listAdminProducts", kind: "read", needs: "products.view", run: () => listAdminProducts(PRODUCT_LIST.parse({})) },
      { name: "getProductListFilterOptions", kind: "read", needs: "products.view", run: () => getProductListFilterOptions() },
      { name: "getAdminProductSheet", kind: "read", needs: "products.view", run: () => getAdminProductSheet(fixture.products.plenty.id) },
      { name: "getAdminProductFormOptions", kind: "read", needs: "products.view", run: () => getAdminProductFormOptions() },
      { name: "listAdminCategories", kind: "read", needs: "categories.view", run: () => listAdminCategories() },
    ];

    describe.each(rows)("$name", (row) => {
      let refusedStaff: StaffFixture;
      let allowedStaff: StaffFixture;

      beforeAll(async () => {
        refusedStaff = await createStaff(everythingBut(row.needs));
        allowedStaff = await createStaff(exactly(row.needs));
      });

      it("sends a signed-out visitor to sign in", async () => {
        await expect(asAccount(null, row.run)).rejects.toMatchObject({ digest: expect.stringMatching(SIGN_IN_REDIRECT) });
      });

      it("answers 404 to a customer", async () => {
        await expectNotFoundDigest(asAccount(customer, row.run));
      });

      it("refuses staff with everything but what it needs, and changes nothing", async () => {
        const before = await row.state?.();
        resetCacheCalls();
        const attempt = asAccount(refusedStaff, row.run);
        if (row.kind === "read") await expectNotFoundDigest(attempt);
        else expectForbidden((await attempt) as Parameters<typeof expectForbidden>[0]);

        if (row.kind === "action") {
          // The page re-renders without the control the role lacks; nothing it would have expired is.
          expect(refreshCount()).toBeGreaterThan(0);
          expect(tagUpdates()).toEqual([]);
        }
        expect(await row.state?.()).toEqual(before);
      });

      it("lets staff with exactly what it needs past the guard", async () => {
        const result = await asAccount(allowedStaff, row.allowedRun ?? row.run);
        if (row.kind === "read") return;
        expect(result).not.toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
        expect((result as { message?: string }).message ?? "").not.toMatch(/^Your role, /);
      });
    });
  });

  // ───────────────────────────── The sheet each role is drawn ─────────────────────────────

  describe("the sheet", () => {
    it("opens every group to the Owner", async () => {
      const sheet = await readSheet(owner, fixture.products.plenty.id);
      expect(sheet.access).toEqual({
        mode: "edit",
        viewOnlyNote: null,
        locks: { content: null, price: null, stock: null, status: null },
        statuses: [ProductStatus.DRAFT, ProductStatus.ACTIVE],
        canArchive: true,
        canAddVariant: true,
        canSetVariantPrice: true,
        canSetVariantStock: true,
        picturesLock: null,
      });
    });

    it("locks prices, stock and status for a Catalog editor, and says who can change them", async () => {
      const editor = await createStaff("role-catalog");
      const sheet = await readSheet(editor, fixture.products.plenty.id);
      expect(sheet.access).toEqual({
        mode: "edit",
        viewOnlyNote: null,
        locks: {
          content: null,
          price: "Prices are locked for your role, Catalog editor. Someone with 'Change prices' can edit them.",
          stock: "Stock counts are locked for your role, Catalog editor. Someone with 'Change stock' can edit them.",
          status:
            "The status is locked for your role, Catalog editor. Someone with 'Publish products' or 'Archive products' can change it.",
        },
        statuses: [],
        canArchive: false,
        canAddVariant: true,
        canSetVariantPrice: false,
        canSetVariantStock: false,
        picturesLock: null,
      });
    });

    it("draws the stock form for Warehouse, and a view-only sheet for a role that may only look", async () => {
      const warehouse = await createStaff("role-warehouse");
      const stock = await readSheet(warehouse, fixture.products.sized.id);
      expect(stock.access).toMatchObject({
        mode: "stock",
        viewOnlyNote: "View only, except the stock counts. Your role, Warehouse, can change those under Variants.",
        locks: {
          content: "Product details are locked for your role, Warehouse. Someone with 'Edit product details' can edit them.",
          price: "Prices are locked for your role, Warehouse. Someone with 'Change prices' can edit them.",
          stock: null,
        },
        canAddVariant: false,
        canArchive: false,
        picturesLock: "Pictures are locked for your role, Warehouse. Someone with 'Update product pictures' can render them.",
      });

      const viewer = await createStaff(exactly("products.view"));
      const view = await readSheet(viewer, fixture.products.sized.id);
      expect(view.access.mode).toBe("view");
      expect(view.access.viewOnlyNote).toMatch(/^View only\. Your role, Test role [^,]+, can't change products\.$/);
      expect(view.access.statuses).toEqual([]);
    });
  });

  // ───────────────────────────── Field groups ─────────────────────────────

  describe("field groups", () => {
    it("saves a Catalog editor's content and none of the prices, stock or status it posts", async () => {
      const editor = await createStaff("role-catalog");
      const productId = fixture.products.plenty.id;
      const before = await storedProduct(productId);
      const sheet = await readSheet(editor, productId);
      const tampered = sheetForm(
        sheet,
        { tagline: "Rewritten by the catalogue editor", basePrice: "1", compareAtPrice: "900", status: ProductStatus.DRAFT },
        () => ({ price: "5", stock: "999" }),
      );

      const state = await asAccount(editor, () => saveProductAction(productId, IDLE_FORM_STATE, tampered));
      expect(state).toMatchObject({ status: "success" });
      const after = await storedProduct(productId);
      expect(after.tagline).toBe("Rewritten by the catalogue editor");
      expect({ ...after, tagline: before.tagline }).toEqual(before);
      expect(tagUpdates()).toContain(CacheTags.product(fixture.products.plenty.slug));

      // Posting the archive does not archive either: the status is not the editor's to change.
      const archived = await asAccount(editor, () =>
        saveProductAction(productId, IDLE_FORM_STATE, sheetForm(sheet, { tagline: after.tagline, status: ProductStatus.ARCHIVED })),
      );
      expect(archived).toMatchObject({ status: "success" });
      expect((await storedProduct(productId)).status).toBe(ProductStatus.ACTIVE);
      expectForbidden(await asAccount(editor, () => archiveProductAction(productId)));
    });

    it("saves only the prices of a role that may change only prices", async () => {
      const pricer = await createStaff(["products.price"]);
      const productId = fixture.products.plenty.id;
      const before = await storedProduct(productId);
      const sheet = await readSheet(pricer, productId);
      expect(sheet.access).toMatchObject({ mode: "edit", locks: { price: null }, canAddVariant: false });

      const posted = sheetForm(sheet, { tagline: "Rewritten by the pricing role", basePrice: "180" }, (_variant, index) =>
        index === 0 ? { price: "190", stock: "1" } : {},
      );
      const state = await asAccount(pricer, () => saveProductAction(productId, IDLE_FORM_STATE, posted));
      expect(state).toMatchObject({ status: "success" });
      const after = await storedProduct(productId);
      expect(after.basePrice).toBe(18_000);
      expect(after.variants[0]?.price).toBe(19_000);
      expect(after.tagline).toBe(before.tagline);
      expect(after.variants.map((variant) => variant.inventory)).toEqual(before.variants.map((variant) => variant.inventory));
    });

    it("adds a variant without a price or stock of its own for a role that may not set them", async () => {
      const editor = await createStaff(exactly("products.edit"));
      const productId = fixture.products.scarce.id;
      const sheet = await readSheet(editor, productId);
      expect(sheet.access).toMatchObject({ canAddVariant: true, canSetVariantPrice: false, canSetVariantStock: false });

      const sku = `ITEST-${run()}-FORCED`.toUpperCase();
      const posted = form({ colorKey: NEW_COLORS.forced, finish: "", size: "", sku, price: "999", stock: "5" });
      const state = await asAccount(editor, () => addVariantAction(productId, IDLE_FORM_STATE, posted));
      expect(state).toMatchObject({ status: "success" });
      const variant = await db.productVariant.findUniqueOrThrow({
        where: { sku },
        select: { price: true, inventory: { select: { quantity: true } } },
      });
      expect(variant).toEqual({ price: null, inventory: { quantity: 0 } });

      const full = await createStaff(["products.edit", "products.price", "products.stock"]);
      const pricedSku = `ITEST-${run()}-PRICED`.toUpperCase();
      const priced = form({ colorKey: NEW_COLORS.priced, finish: "Matte", size: "", sku: pricedSku, price: "150", stock: "4" });
      expect(await asAccount(full, () => addVariantAction(productId, IDLE_FORM_STATE, priced))).toMatchObject({ status: "success" });
      const kept = await db.productVariant.findUniqueOrThrow({
        where: { sku: pricedSku },
        select: { price: true, inventory: { select: { quantity: true } } },
      });
      expect(kept).toEqual({ price: 15_000, inventory: { quantity: 4 } });
    });
  });

  // ───────────────────────────── Stock form ─────────────────────────────

  describe("stock form", () => {
    let warehouse: StaffFixture;
    const productId = () => fixture.products.sized.id;
    const variantIds = () => fixture.products.sized.variantIds;
    const save = (rows: readonly StockRowFields[]) =>
      asAccount(warehouse, () => saveProductStockAction(productId(), IDLE_FORM_STATE, stockForm(rows)));

    beforeAll(async () => {
      warehouse = await createStaff("role-warehouse");
    });

    it("saves Warehouse's counts and expires what the store showed", async () => {
      const sheet = await readSheet(warehouse, productId());
      const rows = sheet.variants.map((variant, index) => ({ id: variant.id, stock: 12 + index, stockWas: variant.stock }));
      const state = await save(rows);
      expect(state).toMatchObject({ status: "success", message: `The stock of ${fixture.products.sized.name} is saved.` });
      expect(await shelf(productId())).toEqual([12, 13]);
      expect(tagUpdates()).toEqual(expect.arrayContaining([CacheTags.products, CacheTags.product(fixture.products.sized.slug)]));
      expect(refreshCount()).toBe(1);
    });

    it("says so when no count changed, and expires nothing", async () => {
      const counts = await shelf(productId());
      const state = await save(variantIds().map((id, index) => ({ id, stock: counts[index] ?? 0, stockWas: counts[index] ?? 0 })));
      expect(state).toMatchObject({ status: "success", message: expect.stringContaining("no count changed") });
      expect(tagUpdates()).toEqual([]);
    });

    it("refuses a count an order changed meanwhile, under its row, writes no count, and re-renders the page", async () => {
      const sheet = await readSheet(warehouse, productId());
      const [first] = variantIds();
      // An order takes two units of the first variant after the form was drawn with 12.
      await db.inventory.update({ where: { variantId: first }, data: { quantity: 10 } });

      const rows = sheet.variants.map((variant) => ({ id: variant.id, stock: variant.stock + 5, stockWas: variant.stock }));
      const state = await save(rows);
      expect(state.message).toBe("Stock changed while you were editing.");
      expect(errorOf(state)["variants.0.stock"]?.[0]).toContain("changed this to 10");
      expect(await shelf(productId())).toEqual([10, 13]);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(1);

      const fresh = await readSheet(warehouse, productId());
      const retry = await save(fresh.variants.map((variant) => ({ id: variant.id, stock: 15, stockWas: variant.stock })));
      expect(retry).toMatchObject({ status: "success" });
      expect(await shelf(productId())).toEqual([15, 15]);
    });

    it("refuses rows that are not the product's variants, once each, and writes nothing", async () => {
      const counts = await shelf(productId());
      const otherCounts = await shelf(fixture.products.plenty.id);
      const [first = ""] = variantIds();
      const foreign = await save([
        { id: first, stock: 1, stockWas: counts[0] ?? 0 },
        { id: fixture.products.plenty.variantIds[0] ?? "", stock: 1, stockWas: 50 },
      ]);
      expect(foreign).toMatchObject({ status: "error", message: expect.stringContaining("variants changed while you were counting") });
      const doubled = await save([
        { id: first, stock: 1, stockWas: counts[0] ?? 0 },
        { id: first, stock: 2, stockWas: counts[0] ?? 0 },
      ]);
      expect(doubled).toMatchObject({ status: "error", message: expect.stringContaining("variants changed while you were counting") });
      expect(await shelf(productId())).toEqual(counts);
      expect(await shelf(fixture.products.plenty.id)).toEqual(otherCounts);
    });

    it("writes only the stock when Warehouse posts the whole sheet, and refuses it the rest", async () => {
      const before = await storedProduct(productId());
      const sheet = await readSheet(warehouse, productId());
      const posted = sheetForm(sheet, { tagline: "Rewritten by the warehouse", basePrice: "1", status: ProductStatus.DRAFT }, () => ({
        stock: "30",
        price: "2",
      }));
      const state = await asAccount(warehouse, () => saveProductAction(productId(), IDLE_FORM_STATE, posted));
      expect(state).toMatchObject({ status: "success" });
      const after = await storedProduct(productId());
      expect(after.variants.map((variant) => variant.inventory?.quantity)).toEqual([30, 30]);
      const withoutStock = (product: typeof before) => ({
        ...product,
        variants: product.variants.map((variant) => ({ ...variant, inventory: null })),
      });
      expect(withoutStock(after)).toEqual(withoutStock(before));

      const variant = form({ colorKey: NEW_COLORS.guard, finish: "", size: "", sku: `ITEST-${run()}-WAREHOUSE`, price: "", stock: "1" });
      expectForbidden(await asAccount(warehouse, () => addVariantAction(productId(), IDLE_FORM_STATE, variant)));
      expectForbidden(await asAccount(warehouse, () => archiveProductAction(productId())));
    });
  });

  // ───────────────────────────── Status moves ─────────────────────────────

  describe("status moves", () => {
    const productId = () => fixture.products.backorder.id;
    const storedStatus = async () => (await storedProduct(productId())).status;

    async function move(account: StaffFixture, status: ProductStatus, changes: Record<string, string> = {}): Promise<FormState> {
      const sheet = await readSheet(owner, productId());
      return asAccount(account, () => saveProductAction(productId(), IDLE_FORM_STATE, sheetForm(sheet, { status, ...changes })));
    }

    it("lets a role that may publish move a product between draft and on sale, and nothing else", async () => {
      const publisher = await createStaff(["products.publish"]);
      await setStatus(productId(), ProductStatus.DRAFT);
      const draft = await readSheet(publisher, productId());
      expect(draft.access).toMatchObject({ mode: "edit", statuses: [ProductStatus.DRAFT, ProductStatus.ACTIVE], canArchive: false });
      expect(draft.access.locks.status).toBeNull();

      expect(await move(publisher, ProductStatus.ACTIVE, { tagline: "Rewritten by the publisher" })).toMatchObject({ status: "success" });
      expect(await storedProduct(productId())).toMatchObject({ status: ProductStatus.ACTIVE, tagline: "Test product" });
      expect(await move(publisher, ProductStatus.DRAFT)).toMatchObject({ status: "success" });
      expect(await storedStatus()).toBe(ProductStatus.DRAFT);

      await setStatus(productId(), ProductStatus.ARCHIVED);
      const archived = await readSheet(publisher, productId());
      expect(archived.access.statuses).toEqual([ProductStatus.ARCHIVED]);
      expect(archived.access.locks.status).toMatch(
        /^Some status changes are locked for your role, Test role [^,]+\. Someone with 'Archive products' can make them\.$/,
      );
      for (const status of [ProductStatus.DRAFT, ProductStatus.ACTIVE]) {
        resetCacheCalls();
        expectForbidden(await move(publisher, status));
        expect(refreshCount()).toBe(1);
        expect(tagUpdates()).toEqual([]);
        expect(await storedStatus()).toBe(ProductStatus.ARCHIVED);
      }
    });

    it("lets a role that may archive bring a product back as a draft, but not put it on sale", async () => {
      const archiver = await createStaff(["products.archive"]);
      await setStatus(productId(), ProductStatus.ARCHIVED);
      const sheet = await readSheet(archiver, productId());
      expect(sheet.access).toMatchObject({ statuses: [ProductStatus.DRAFT, ProductStatus.ARCHIVED], canArchive: true });
      expect(sheet.access.locks.status).toMatch(/Someone with 'Publish products' can make them\.$/);

      expectForbidden(await move(archiver, ProductStatus.ACTIVE));
      expect(await storedStatus()).toBe(ProductStatus.ARCHIVED);
      expect(await move(archiver, ProductStatus.DRAFT)).toMatchObject({ status: "success" });
      expect(await storedStatus()).toBe(ProductStatus.DRAFT);
      expectForbidden(await move(archiver, ProductStatus.ACTIVE));
      expect(await storedStatus()).toBe(ProductStatus.DRAFT);
      expect(await asAccount(archiver, () => archiveProductAction(productId()))).toMatchObject({ ok: true });
      expect(await storedStatus()).toBe(ProductStatus.ARCHIVED);
    });

    it("needs both keys to put an archived product back on sale", async () => {
      const both = await createStaff(["products.archive", "products.publish"]);
      await setStatus(productId(), ProductStatus.ARCHIVED);
      const sheet = await readSheet(both, productId());
      expect(sheet.access.statuses).toEqual([ProductStatus.DRAFT, ProductStatus.ACTIVE, ProductStatus.ARCHIVED]);
      expect(await move(both, ProductStatus.ACTIVE)).toMatchObject({ status: "success" });
      expect(await storedStatus()).toBe(ProductStatus.ACTIVE);
    });

    it("checks the copy a product goes on sale with as stored, when the role may not edit it", async () => {
      const publisher = await createStaff(["products.publish"]);
      await db.product.update({ where: { id: productId() }, data: { status: ProductStatus.DRAFT, tagline: "" } });
      try {
        // The form posts a tagline the save would not write: the stored one is still empty.
        const state = await move(publisher, ProductStatus.ACTIVE, { tagline: "Filled in by tampering" });
        expect(Object.keys(errorOf(state))).toEqual(["tagline"]);
        expect(await storedProduct(productId())).toMatchObject({ status: ProductStatus.DRAFT, tagline: "" });
      } finally {
        await db.product.update({ where: { id: productId() }, data: { tagline: "Test product" } });
      }
    });
  });
});
