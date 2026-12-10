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
  saveProductAction,
} from "@/actions/admin/catalog";
import { moneyInputValue } from "@/components/admin/catalog/labels";
import { ProductStatus, Role } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  DUPLICATE_CATEGORY_SLUG_MESSAGE,
  DUPLICATE_PRODUCT_SLUG_MESSAGE,
  DUPLICATE_SKU_MESSAGE,
  PRODUCT_LIST,
} from "@/lib/validation/admin/catalog";
import {
  getAdminProductSheet,
  listAdminCategories,
  listAdminProducts,
  type AdminProductSheet,
  type AdminVariantRow,
} from "@/server/admin";
import { CacheTags } from "@/server/cache-tags";
import { getProductBySlug, listProducts } from "@/server/catalog";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

/**
 * The admin catalogue: the product list, a new product, the product sheet, archiving, and the
 * categories. The products and categories are made for this run (their slugs carry the run id) and
 * removed afterwards, so the seeded catalogue neither leaks into the results nor changes.
 */

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "ccatalogunknown000000000000";
/** A colour of the seeded catalogue that the fixture does not use, so its name and swatch are the seed's. */
const SEED_COLOR = "walnut";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

type VariantFields = Partial<Record<"sku" | "price" | "compareAtPrice" | "stock" | "stockWas", string>>;

/** The sheet as the browser posts it, from what the page drew, with some fields changed. */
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
  for (const spec of sheet.specs) {
    data.append("specs.group", spec.group);
    data.append("specs.label", spec.label);
    data.append("specs.value", spec.value);
  }
  for (const faq of sheet.faqs) {
    data.append("faqs.question", faq.question);
    data.append("faqs.answer", faq.answer);
  }
  return data;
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

describe.skipIf(!hasSeededDatabase)("admin catalogue", () => {
  let fixture: CommerceFixture;
  let brandId = "";
  let categoryId = "";
  let categorySlug = "";
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();

  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);

  async function expectAdminOnly(work: () => Promise<unknown>): Promise<void> {
    await expect(asCustomer(work)).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
    await expect(signedOut(work)).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;/) });
  }

  const run = () => fixture.run;
  const draftSlug = () => `itest-${run()}-draft`;
  const draftSku = () => `ITEST-${run()}-DRAFT-WAL`.toUpperCase();
  const draftName = () => `Itest ${run()} Draft`;

  async function readSheet(productId: string): Promise<AdminProductSheet> {
    const sheet = await asAdmin(() => getAdminProductSheet(productId));
    if (!sheet) throw new Error(`No sheet for ${productId}`);
    return sheet;
  }

  async function draftId(): Promise<string> {
    const product = await db.product.findUniqueOrThrow({ where: { slug: draftSlug() }, select: { id: true } });
    return product.id;
  }

  beforeAll(async () => {
    fixture = await createCommerceFixture();
    const plenty = await db.product.findUniqueOrThrow({
      where: { id: fixture.products.plenty.id },
      select: { brandId: true, categoryId: true, category: { select: { slug: true } } },
    });
    brandId = plenty.brandId;
    categoryId = plenty.categoryId;
    categorySlug = plenty.category.slug;
    const admin = await fixture.createCustomer("catalog-admin");
    await db.user.update({ where: { id: admin.id }, data: { role: Role.ADMIN } });
    const customer = await fixture.createCustomer("catalog-customer");
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    const prefix = `itest-${fixture.run}`;
    // What the tests made, if a failing test left it behind: the draft and the extra category.
    await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
    await db.productCategory.deleteMany({ where: { slug: { startsWith: `${prefix}-extra` } } });
    // Removes the users (and their sessions), the fixture products, brand and category.
    await fixture.destroy();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  // ───────────────────────────── Access ─────────────────────────────

  describe("access", () => {
    it("refuses a customer (not found) and sends a signed-out visitor to sign in", async () => {
      const productId = fixture.products.plenty.id;
      await expectAdminOnly(() => listAdminProducts(PRODUCT_LIST.parse({})));
      await expectAdminOnly(() => getAdminProductSheet(productId));
      await expectAdminOnly(() => listAdminCategories());
      await expectAdminOnly(() => createProductAction(IDLE_FORM_STATE, new FormData()));
      await expectAdminOnly(() => saveProductAction(productId, IDLE_FORM_STATE, new FormData()));
      await expectAdminOnly(() => addVariantAction(productId, IDLE_FORM_STATE, new FormData()));
      await expectAdminOnly(() => archiveProductAction(productId));
      await expectAdminOnly(() => saveCategoryAction(IDLE_FORM_STATE, new FormData()));
      await expectAdminOnly(() => deleteCategoryAction(categoryId));
    });

    it("leaves the catalogue as it was when a customer posts", async () => {
      const productId = fixture.products.plenty.id;
      await expect(asCustomer(() => archiveProductAction(productId))).rejects.toBeDefined();
      const product = await db.product.findUniqueOrThrow({ where: { id: productId }, select: { status: true } });
      expect(product.status).toBe(ProductStatus.ACTIVE);
      expect(tagUpdates()).toEqual([]);
    });
  });

  // ───────────────────────────── Product list ─────────────────────────────

  describe("product list", () => {
    const list = (params: Record<string, string>) =>
      asAdmin(() => listAdminProducts(PRODUCT_LIST.parse({ category: categorySlug, ...params })));

    it("finds a product by the SKU of one of its variants", async () => {
      const sku = `${fixture.products.sized.slug}-black-L`.toLowerCase();
      const result = await asAdmin(() => listAdminProducts(PRODUCT_LIST.parse({ q: sku })));
      expect(result.items.map((row) => row.slug)).toEqual([fixture.products.sized.slug]);
      expect(result.total).toBe(1);
    });

    it("sorts by units that can be sold, and reads the stock level from the variants", async () => {
      const result = await list({ sort: "stock", dir: "asc" });
      const { backorder, soldOut, scarce, sized, plenty } = fixture.products;
      expect(result.items.map((row) => row.slug)).toEqual([backorder.slug, soldOut.slug, scarce.slug, sized.slug, plenty.slug]);
      expect(result.items.map((row) => [row.stock, row.stockLevel])).toEqual([
        [0, "out"],
        [0, "out"],
        [1, "low"],
        [40, "in"],
        [100, "in"],
      ]);
    });

    it("filters by stock level and status", async () => {
      const slugs = async (params: Record<string, string>) => (await list(params)).items.map((row) => row.slug).sort();
      expect(await slugs({ stock: "low" })).toEqual([fixture.products.scarce.slug]);
      expect(await slugs({ stock: "out" })).toEqual([fixture.products.backorder.slug, fixture.products.soldOut.slug].sort());
      expect(await slugs({ status: "DRAFT" })).toEqual([]);
    });

    it("prints the price range of variants that sell at different prices", async () => {
      const [first] = fixture.products.sized.variantIds;
      await db.productVariant.update({ where: { id: first }, data: { price: 15_000 } });
      try {
        const [row] = (await list({ q: fixture.products.sized.slug })).items;
        expect(row).toMatchObject({ minPrice: 15_000, maxPrice: 20_000, variantCount: 2 });
      } finally {
        await db.productVariant.update({ where: { id: first }, data: { price: null } });
      }
    });
  });

  // ───────────────────────────── New product ─────────────────────────────

  describe("new product", () => {
    const createFields = () => ({
      name: draftName(),
      slug: draftSlug(),
      brandId,
      categoryId,
      family: "over-ear",
      basePrice: "249",
      colorKey: SEED_COLOR,
      sku: draftSku().toLowerCase(),
      stock: "7",
    });

    it("refuses a slug or a SKU another product already uses, under their fields", async () => {
      const taken = { ...createFields(), slug: fixture.products.plenty.slug, sku: `${fixture.products.plenty.slug}-graphite-one` };
      const state = await asAdmin(() => createProductAction(IDLE_FORM_STATE, form(taken)));
      expect(errorOf(state)).toMatchObject({ slug: [DUPLICATE_PRODUCT_SLUG_MESSAGE], sku: [DUPLICATE_SKU_MESSAGE] });
      expect(await db.product.count({ where: { slug: draftSlug() } })).toBe(0);
    });

    it("refuses a colour outside the catalogue and a family it does not know", async () => {
      const state = await asAdmin(() =>
        createProductAction(IDLE_FORM_STATE, form({ ...createFields(), colorKey: "chartreuse", family: "teapot" })),
      );
      expect(Object.keys(errorOf(state))).toEqual(["family"]);
      const colorState = await asAdmin(() => createProductAction(IDLE_FORM_STATE, form({ ...createFields(), colorKey: "chartreuse" })));
      expect(Object.keys(errorOf(colorState))).toEqual(["colorKey"]);
    });

    it("creates a draft with one variant, its stock and a 3D model, then opens its sheet", async () => {
      await expect(asAdmin(() => createProductAction(IDLE_FORM_STATE, form(createFields())))).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;[a-z]+;\/admin\/products\/[a-z0-9]+;/),
      });
      const product = await db.product.findUniqueOrThrow({
        where: { slug: draftSlug() },
        select: {
          status: true,
          basePrice: true,
          model3d: true,
          searchText: true,
          variants: { select: { sku: true, colorKey: true, isDefault: true, inventory: { select: { quantity: true } } } },
        },
      });
      expect(product).toMatchObject({ status: ProductStatus.DRAFT, basePrice: 24_900 });
      expect(product.variants).toEqual([
        { sku: draftSku(), colorKey: SEED_COLOR, isDefault: true, inventory: { quantity: 7 } },
      ]);
      expect(product.model3d).toMatchObject({ kind: "procedural", family: "over-ear", colorways: { [SEED_COLOR]: {} } });
      expect(product.searchText).toContain(draftName().toLowerCase());
      // A draft is in no cached read of the store: nothing expires.
      expect(tagUpdates()).toEqual([]);
    });

    it("keeps the draft out of the store's reads", async () => {
      expect(await getProductBySlug(draftSlug())).toBeNull();
      const listing = await listProducts({ category: categorySlug, pageSize: 48 });
      expect(listing.items.map((card) => card.slug)).not.toContain(draftSlug());
      const search = await listProducts({ q: draftName() });
      expect(search.items.map((card) => card.slug)).not.toContain(draftSlug());
    });
  });

  // ───────────────────────────── Product sheet ─────────────────────────────

  describe("product sheet", () => {
    it("refuses a slug another product uses, and an id that is not one of its variants", async () => {
      const sheet = await readSheet(await draftId());
      const state = await asAdmin(() =>
        saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, { slug: fixture.products.plenty.slug })),
      );
      expect(errorOf(state)).toMatchObject({ slug: [DUPLICATE_PRODUCT_SLUG_MESSAGE] });

      const foreign = sheetForm(sheet);
      foreign.set("variants.id", fixture.products.plenty.variantIds[0] ?? "");
      const foreignState = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, foreign));
      expect(foreignState).toMatchObject({ status: "error" });
      const product = await db.product.findUniqueOrThrow({ where: { id: sheet.id }, select: { slug: true } });
      expect(product.slug).toBe(draftSlug());
    });

    it("asks for the copy before publishing, and archives only through its own action", async () => {
      const sheet = await readSheet(await draftId());
      const publish = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, { status: "ACTIVE" })));
      expect(Object.keys(errorOf(publish)).sort()).toEqual(["description", "dimensions", "materials", "tagline"]);
      const archive = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, { status: "ARCHIVED" })));
      expect(Object.keys(errorOf(archive))).toEqual(["status"]);
    });

    it("publishes the draft with its copy, writes the stock, and expires what the store showed", async () => {
      const sheet = await readSheet(await draftId());
      const copy = {
        status: "ACTIVE",
        tagline: "A test pair",
        description: "First paragraph.\r\n\r\nSecond paragraph.",
        materials: "Aluminium",
        dimensions: "190 × 170 × 80 mm",
        tags: "Wireless, test, wireless",
      };
      const state = await asAdmin(() =>
        saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, copy, () => ({ stock: "12" }))),
      );
      expect(state).toMatchObject({ status: "success" });

      const product = await db.product.findUniqueOrThrow({
        where: { id: sheet.id },
        select: { status: true, publishedAt: true, description: true, tags: true },
      });
      expect(product).toMatchObject({ status: ProductStatus.ACTIVE, description: "First paragraph.\n\nSecond paragraph.", tags: "wireless,test" });
      expect(product.publishedAt).not.toBeNull();
      const inventory = await db.inventory.findUniqueOrThrow({ where: { variantId: sheet.variants[0]?.id }, select: { quantity: true } });
      expect(inventory.quantity).toBe(12);

      expect(tagUpdates()).toEqual(
        expect.arrayContaining([CacheTags.products, CacheTags.product(draftSlug()), CacheTags.categories]),
      );
      expect(refreshCount()).toBe(1);
      expect(await getProductBySlug(draftSlug())).toMatchObject({ slug: draftSlug(), tagline: "A test pair" });
    });

    it("stops a stock write when an order changed the count while the sheet was open", async () => {
      const sheet = await readSheet(await draftId());
      const variantId = sheet.variants[0]?.id ?? "";
      // An order takes two units after the sheet was drawn with 12.
      await db.inventory.update({ where: { variantId }, data: { quantity: 10 } });

      const state = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(sheet, {}, () => ({ stock: "20" }))));
      expect(errorOf(state)["variants.0.stock"]?.[0]).toContain("changed this to 10");
      expect((await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(10);
      // The page is drawn again, so the next save compares with 10.
      expect(refreshCount()).toBe(1);

      const fresh = await readSheet(sheet.id);
      const retry = await asAdmin(() => saveProductAction(sheet.id, IDLE_FORM_STATE, sheetForm(fresh, {}, () => ({ stock: "20" }))));
      expect(retry).toMatchObject({ status: "success" });
      expect((await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(20);
    });

    it("adds a variant in a catalogue colour, with its stock and its colour in the 3D model", async () => {
      const productId = await draftId();
      const sku = `ITEST-${run()}-DRAFT-STO`.toUpperCase();
      const state = await asAdmin(() =>
        addVariantAction(productId, IDLE_FORM_STATE, form({ colorKey: "stone", finish: "", size: "", sku, price: "", stock: "3" })),
      );
      expect(state).toMatchObject({ status: "success" });
      const product = await db.product.findUniqueOrThrow({
        where: { id: productId },
        select: { model3d: true, variants: { where: { sku }, select: { colorKey: true, inventory: { select: { quantity: true } } } } },
      });
      expect(product.variants).toEqual([{ colorKey: "stone", inventory: { quantity: 3 } }]);
      expect(product.model3d).toMatchObject({ colorways: { stone: {}, [SEED_COLOR]: {} } });
      expect(tagUpdates()).toContain(CacheTags.product(draftSlug()));

      const again = await asAdmin(() =>
        addVariantAction(productId, IDLE_FORM_STATE, form({ colorKey: "stone", finish: "", size: "", sku: `${sku}-2`, price: "", stock: "1" })),
      );
      expect(again).toMatchObject({ status: "error" });
    });

    it("archives the product: the store stops showing it", async () => {
      const productId = await draftId();
      const result = await asAdmin(() => archiveProductAction(productId));
      // It was on sale, so the confirmation says it leaves the store.
      expect(result).toMatchObject({ ok: true, message: expect.stringContaining("The store no longer shows it") });
      expect(tagUpdates()).toEqual(expect.arrayContaining([CacheTags.products, CacheTags.product(draftSlug())]));
      expect(await getProductBySlug(draftSlug())).toBeNull();
      const missing = await asAdmin(() => archiveProductAction(UNKNOWN_ID));
      expect(missing).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    });
  });

  // ───────────────────────────── Categories ─────────────────────────────

  describe("categories", () => {
    const extraSlug = () => `itest-${run()}-extra`;
    const categoryFields = (fields: Record<string, string> = {}) => ({
      categoryId: "",
      name: `Itest ${run()} Extra`,
      slug: extraSlug(),
      description: "Created by an integration test.",
      position: "90",
      parentId: "",
      imageUrl: "",
      ...fields,
    });

    async function extraId(): Promise<string> {
      return (await db.productCategory.findUniqueOrThrow({ where: { slug: extraSlug() }, select: { id: true } })).id;
    }

    it("adds a category and expires the taxonomy and the product lists", async () => {
      const state = await asAdmin(() => saveCategoryAction(IDLE_FORM_STATE, form(categoryFields())));
      expect(state).toMatchObject({ status: "success" });
      expect(tagUpdates()).toEqual([CacheTags.categories, CacheTags.products]);
      const rows = await asAdmin(() => listAdminCategories());
      expect(rows.find((row) => row.slug === extraSlug())).toMatchObject({ productCount: 0, position: 90, isInMenu: false });
    });

    it("refuses a slug another category uses, and a picture path outside /images", async () => {
      const state = await asAdmin(() =>
        saveCategoryAction(IDLE_FORM_STATE, form(categoryFields({ slug: categorySlug, imageUrl: "javascript:alert(1)" }))),
      );
      const errors = errorOf(state);
      expect(errors.imageUrl).toHaveLength(1);
      const slugState = await asAdmin(() => saveCategoryAction(IDLE_FORM_STATE, form(categoryFields({ slug: categorySlug }))));
      expect(errorOf(slugState)).toMatchObject({ slug: [DUPLICATE_CATEGORY_SLUG_MESSAGE] });
    });

    it("files a category under a parent, and refuses a loop", async () => {
      const id = await extraId();
      const nested = await asAdmin(() => saveCategoryAction(IDLE_FORM_STATE, form(categoryFields({ categoryId: id, parentId: categoryId }))));
      expect(nested).toMatchObject({ status: "success" });

      const fixtureCategory = await db.productCategory.findUniqueOrThrow({ where: { id: categoryId } });
      const loop = await asAdmin(() =>
        saveCategoryAction(
          IDLE_FORM_STATE,
          form({
            categoryId,
            name: fixtureCategory.name,
            slug: fixtureCategory.slug,
            description: fixtureCategory.description,
            position: String(fixtureCategory.position),
            parentId: id,
            imageUrl: "",
          }),
        ),
      );
      expect(Object.keys(errorOf(loop))).toEqual(["parentId"]);

      const rows = await asAdmin(() => listAdminCategories());
      expect(rows.find((row) => row.id === id)).toMatchObject({ parentName: fixtureCategory.name, isInMenu: false });
      expect(rows.find((row) => row.id === categoryId)).toMatchObject({ childCount: 1, isInMenu: true });
    });

    it("never closes a loop when two saves cross at the same moment", async () => {
      const create = (label: string) =>
        db.productCategory.create({
          data: { slug: `itest-${run()}-${label}`, name: `Itest ${run()} ${label}`, description: "Created by an integration test.", position: 91 },
          select: { id: true, slug: true, name: true, description: true, position: true },
        });
      const first = await create("cross-a");
      const second = await create("cross-b");
      const fileUnder = (category: typeof first, parentId: string) =>
        asAdmin(() =>
          saveCategoryAction(
            IDLE_FORM_STATE,
            form({
              categoryId: category.id,
              name: category.name,
              slug: category.slug,
              description: category.description,
              position: String(category.position),
              parentId,
              imageUrl: "",
            }),
          ),
        );
      try {
        // Each save alone is fine; together they would file each category under the other.
        const states = await Promise.all([fileUnder(first, second.id), fileUnder(second, first.id)]);
        expect(states.map((state) => state.status).sort()).toEqual(["error", "success"]);
        const refused = states.find((state) => state.status === "error");
        if (refused) expect(Object.keys(errorOf(refused))).toEqual(["parentId"]);
        const stored = await db.productCategory.findMany({ where: { id: { in: [first.id, second.id] } }, select: { parentId: true } });
        expect(stored.filter((row) => row.parentId !== null)).toHaveLength(1);
      } finally {
        await db.productCategory.deleteMany({ where: { id: { in: [first.id, second.id] } } });
      }
    });

    it("deletes only an empty category, and says why one that holds products cannot go", async () => {
      const held = await asAdmin(() => deleteCategoryAction(categoryId));
      expect(held).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      if (!held.ok) expect(held.error.message).toMatch(/still holds \d+ products and has 1 sub-category/);
      expect(await db.productCategory.count({ where: { id: categoryId } })).toBe(1);

      const id = await extraId();
      const deleted = await asAdmin(() => deleteCategoryAction(id));
      expect(deleted).toMatchObject({ ok: true });
      expect(tagUpdates()).toEqual([CacheTags.categories, CacheTags.products]);
      expect(await db.productCategory.count({ where: { id } })).toBe(0);
    });
  });
});
