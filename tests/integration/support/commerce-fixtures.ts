/**
 * Catalog, shipping, coupons and customers created for one commerce test file, with names unique to the
 * run, so the tests do not depend on (or disturb) the seeded catalog. `destroy()` removes what it made.
 * Prices: every fixture variant costs $200 (20000 cents). Shipping "ground" is $8, free from $150,
 * everywhere; "nordic" is $32 to Denmark and Sweden only. Denmark taxes 25%.
 */
import { randomBytes } from "node:crypto";

import { DiscountType, ProductStatus } from "@/generated/prisma/enums";
import { SESSION_USER_SELECT } from "@/lib/auth/session-user";
import { db } from "@/lib/db";
import type { PlaceOrderInput } from "@/lib/validation/checkout";
import type { SessionUser } from "@/types/account";

export const FIXTURE_PRICE = 20_000;
const DAY_MS = 24 * 60 * 60 * 1000;

interface VariantSpec {
  colorKey: string;
  size?: string;
  quantity: number;
  allowBackorder?: boolean;
}

export interface FixtureProduct {
  id: string;
  slug: string;
  name: string;
  variantIds: string[];
}

export interface CommerceFixture {
  run: string;
  products: {
    /** Two colourways, 50 units each. */
    plenty: FixtureProduct;
    /** One unit on the shelf. */
    scarce: FixtureProduct;
    /** Nothing on the shelf, backorders allowed. */
    backorder: FixtureProduct;
    /** Nothing on the shelf. */
    soldOut: FixtureProduct;
    /** Two sizes: a buyer must choose. */
    sized: FixtureProduct;
  };
  shipping: { ground: string; nordic: string };
  coupons: { tenPercent: string; minimum500: string; expired: string; singleUse: string; freeShipping: string };
  /** Email address unique to this run, for guest orders. */
  email(label: string): string;
  createCustomer(label: string): Promise<SessionUser>;
  destroy(): Promise<void>;
}

async function createProduct(
  ids: { brandId: string; categoryId: string },
  slug: string,
  variants: VariantSpec[],
): Promise<FixtureProduct> {
  const name = `Fixture ${slug}`;
  const product = await db.product.create({
    data: {
      slug,
      name,
      tagline: "Test product",
      description: "Created by an integration test.",
      status: ProductStatus.ACTIVE,
      brandId: ids.brandId,
      categoryId: ids.categoryId,
      basePrice: FIXTURE_PRICE,
      materials: "Aluminium",
      dimensions: "100 × 100 × 100 mm",
      specs: [],
      highlights: [],
      faqs: [],
      publishedAt: new Date(Date.now() - DAY_MS),
      variants: {
        create: variants.map((variant, position) => ({
          sku: `${slug}-${variant.colorKey}-${variant.size ?? "one"}`.toUpperCase(),
          name: variant.size ? `${variant.colorKey} · ${variant.size}` : variant.colorKey,
          colorName: variant.colorKey,
          colorKey: variant.colorKey,
          colorHex: "#333333",
          size: variant.size ?? null,
          position,
          isDefault: position === 0,
          inventory: { create: { quantity: variant.quantity, allowBackorder: variant.allowBackorder ?? false } },
        })),
      },
    },
    select: { id: true, variants: { orderBy: { position: "asc" }, select: { id: true } } },
  });
  return { id: product.id, slug, name, variantIds: product.variants.map((variant) => variant.id) };
}

async function createCoupons(run: string): Promise<CommerceFixture["coupons"]> {
  const code = (suffix: string): string => `IT${run}${suffix}`.toUpperCase();
  const coupons = {
    tenPercent: code("TEN"),
    minimum500: code("MIN"),
    expired: code("OLD"),
    singleUse: code("ONE"),
    freeShipping: code("SHIP"),
  };
  await db.coupon.createMany({
    data: [
      { code: coupons.tenPercent, type: DiscountType.PERCENTAGE, value: 10, perCustomerLimit: 1 },
      { code: coupons.minimum500, type: DiscountType.FIXED_AMOUNT, value: 5_000, minSubtotal: 50_000 },
      {
        code: coupons.expired,
        type: DiscountType.PERCENTAGE,
        value: 15,
        expiresAt: new Date(Date.now() - DAY_MS),
      },
      { code: coupons.singleUse, type: DiscountType.PERCENTAGE, value: 25, usageLimit: 1 },
      { code: coupons.freeShipping, type: DiscountType.FREE_SHIPPING, value: 0 },
    ],
  });
  return coupons;
}

async function createShipping(run: string): Promise<CommerceFixture["shipping"]> {
  const shipping = { ground: `itest-${run}-ground`, nordic: `itest-${run}-nordic` };
  await db.shippingMethod.createMany({
    data: [
      {
        code: shipping.ground,
        name: "Ground",
        description: "Test ground",
        price: 800,
        freeOver: 15_000,
        minDays: 3,
        maxDays: 6,
        countries: ["*"],
        position: -2,
      },
      {
        code: shipping.nordic,
        name: "Nordic express",
        description: "Test express",
        price: 3_200,
        minDays: 1,
        maxDays: 1,
        countries: ["DK", "SE"],
        position: -1,
      },
    ],
  });
  return shipping;
}

export async function createCommerceFixture(): Promise<CommerceFixture> {
  const run = randomBytes(3).toString("hex");
  const prefix = `itest-${run}`;
  const brand = await db.brand.create({
    data: { slug: `${prefix}-brand`, name: "Fixture brand", description: "Test" },
  });
  const category = await db.productCategory.create({
    data: { slug: `${prefix}-category`, name: "Fixture category", description: "Test" },
  });
  const ids = { brandId: brand.id, categoryId: category.id };
  const products = {
    plenty: await createProduct(ids, `${prefix}-plenty`, [
      { colorKey: "graphite", quantity: 50 },
      { colorKey: "sand", quantity: 50 },
    ]),
    scarce: await createProduct(ids, `${prefix}-scarce`, [{ colorKey: "graphite", quantity: 1 }]),
    backorder: await createProduct(ids, `${prefix}-backorder`, [
      { colorKey: "silver", quantity: 0, allowBackorder: true },
    ]),
    soldOut: await createProduct(ids, `${prefix}-sold-out`, [{ colorKey: "black", quantity: 0 }]),
    sized: await createProduct(ids, `${prefix}-sized`, [
      { colorKey: "black", size: "S", quantity: 20 },
      { colorKey: "black", size: "L", quantity: 20 },
    ]),
  };
  const [shipping, coupons] = [await createShipping(run), await createCoupons(run)];
  const emailDomain = `${prefix}.example`;
  const userIds: string[] = [];

  return {
    run,
    products,
    shipping,
    coupons,
    email: (label) => `${label}@${emailDomain}`,
    async createCustomer(label) {
      const user = await db.user.create({
        data: {
          email: `${label}@${emailDomain}`,
          passwordHash: "not-a-real-hash",
          firstName: "Test",
          lastName: label,
        },
        select: SESSION_USER_SELECT,
      });
      userIds.push(user.id);
      return user;
    },
    async destroy() {
      await db.order.deleteMany({ where: { email: { endsWith: `@${emailDomain}` } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
      await db.product.deleteMany({ where: { brandId: brand.id } });
      await db.brand.deleteMany({ where: { id: brand.id } });
      await db.productCategory.deleteMany({ where: { id: category.id } });
      await db.coupon.deleteMany({ where: { code: { in: Object.values(coupons) } } });
      await db.shippingMethod.deleteMany({ where: { code: { in: Object.values(shipping) } } });
    },
  };
}

/** A valid Danish address (no region needed; 25% VAT). */
export function danishAddress(lastName = "Lovelace"): NonNullable<PlaceOrderInput["shippingAddress"]> {
  return {
    firstName: "Ada",
    lastName,
    company: "",
    line1: "Vesterbrogade 10",
    line2: "",
    city: "Copenhagen",
    region: "",
    postalCode: "1620",
    country: "DK",
    phone: "",
  };
}

/** Checkout input for the fixture's ground shipping to Denmark. */
export function checkoutInput(fixture: CommerceFixture, overrides: Partial<PlaceOrderInput> = {}): PlaceOrderInput {
  return {
    email: fixture.email("guest"),
    phone: "",
    shippingAddress: danishAddress(),
    billingAddress: "same",
    shippingMethodCode: fixture.shipping.ground,
    customerNote: "",
    acceptsTerms: true,
    expectedTotal: null,
    ...overrides,
  };
}
