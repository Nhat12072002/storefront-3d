/**
 * The whole seeded database as plain rows, built without touching the database. prisma/seed.ts writes
 * it; the integration tests build it twice to prove that a seed run is deterministic.
 *
 * Every random choice comes from one stream named SEED_STREAM, forked per concern, and every date is an
 * offset from `now`, so the same day always gives the same rows.
 */
import { OWNER_ROLE_ID } from "@/domain/access/presets";
import type { Prisma } from "@/generated/prisma/client";

import { staffTestProfile } from "../people/accounts";
import { SEED_PRODUCTS } from "../products";
import { createRng } from "../support/random";

import { buildCatalog, buildVariantRows } from "./catalog";
import { buildCouponRecords, buildCouponRows, buildShippingMethodRecords, buildShippingMethodRows } from "./commerce";
import { buildContactRows, buildNewsletterRows } from "./engagement";
import { buildImageRows } from "./images";
import { buildInventoryRows } from "./inventory";
import { generateOrderHistory } from "./orders/history";
import { buildOrderTables, redemptionsByCoupon, unitsSoldByProduct } from "./orders/rows";
import { ACCOUNT_PROFILES, PersonFactory, createAccountPerson, createGeneratedCustomers, type SeedAccounts } from "./people";
import { buildProductRows, type ProductStats } from "./product-rows";
import { buildReviewRows, planReviews, ratingsByProduct } from "./reviews";
import { buildBrandRows, buildCategoryRows, buildCollectionProductRows, buildCollectionRows } from "./taxonomy";
import { buildAddressRows, buildStaffMemberRows, buildUserRows, type SeedAccount } from "./user-rows";

const SEED_STREAM = "sotto-seed";

export interface SeedDataset {
  users: Prisma.UserCreateManyInput[];
  /** Staff accounts and their roles. The roles themselves are the presets, written from code. */
  staffMembers: Prisma.StaffMemberCreateManyInput[];
  addresses: Prisma.AddressCreateManyInput[];
  brands: Prisma.BrandCreateManyInput[];
  categories: Prisma.ProductCategoryCreateManyInput[];
  collections: Prisma.CollectionCreateManyInput[];
  products: Prisma.ProductCreateManyInput[];
  variants: Prisma.ProductVariantCreateManyInput[];
  inventory: Prisma.InventoryCreateManyInput[];
  images: Prisma.ProductImageCreateManyInput[];
  collectionProducts: Prisma.CollectionProductCreateManyInput[];
  shippingMethods: Prisma.ShippingMethodCreateManyInput[];
  coupons: Prisma.CouponCreateManyInput[];
  orders: Prisma.OrderCreateManyInput[];
  orderItems: Prisma.OrderItemCreateManyInput[];
  orderEvents: Prisma.OrderEventCreateManyInput[];
  payments: Prisma.PaymentCreateManyInput[];
  reviews: Prisma.ReviewCreateManyInput[];
  newsletterSubscribers: Prisma.NewsletterSubscriberCreateManyInput[];
  contactMessages: Prisma.ContactMessageCreateManyInput[];
}

export interface SeedDatasetInput {
  /** Midnight UTC of the day of seeding (startOfUtcDay). */
  now: Date;
  /** Emails (lowercase) and bcrypt hashes of the accounts people sign in with, staff included. */
  accounts: SeedAccounts;
}

function productStats(
  productIds: readonly string[],
  sold: ReadonlyMap<string, number>,
  ratings: ReadonlyMap<string, { average: number; count: number }>,
): Map<string, ProductStats> {
  return new Map(
    productIds.map((id) => [
      id,
      { salesCount: sold.get(id) ?? 0, ratingAverage: ratings.get(id)?.average ?? 0, ratingCount: ratings.get(id)?.count ?? 0 },
    ]),
  );
}

/** Everything the rows are made from: the catalog, the people, a year of orders and the reviews. */
function simulateShop({ now, accounts }: SeedDatasetInput) {
  const rng = createRng(SEED_STREAM);
  const catalog = buildCatalog(SEED_PRODUCTS, now);
  const methods = buildShippingMethodRecords();
  const coupons = buildCouponRecords(now);
  // Every address an account is seeded with is reserved, so no generated customer, guest or subscriber
  // is given one of them.
  const factory = new PersonFactory([accounts.admin.email, accounts.customer.email, ...accounts.staff.map((staff) => staff.email)]);
  const admin = createAccountPerson(ACCOUNT_PROFILES.admin, accounts.admin.email, now);
  const demoCustomer = createAccountPerson(ACCOUNT_PROFILES.customer, accounts.customer.email, now);
  const customers = createGeneratedCustomers(factory, rng.fork("customers"), now);
  const orders = generateOrderHistory({ now, catalog, methods, coupons, customers, demoCustomer, factory }, rng.fork("orders"));
  const reviews = planReviews({ orders, catalog, demoCustomer, now }, rng.fork("reviews"));
  // Staff come last and draw nothing from the random streams (they place no orders and are not on the
  // mailing list), so adding them changes no other row, unless a generated customer would have had a
  // staff address: that customer gets the next free one instead.
  const staff = accounts.staff.map((account): SeedAccount => {
    const profile = staffTestProfile(account.roleId);
    return { person: createAccountPerson(profile, account.email, now), roleId: account.roleId, passwordHash: account.passwordHash, profile };
  });
  const seedAccounts: SeedAccount[] = [
    { person: admin, roleId: OWNER_ROLE_ID, passwordHash: accounts.admin.passwordHash, profile: ACCOUNT_PROFILES.admin },
    { person: demoCustomer, roleId: null, passwordHash: accounts.customer.passwordHash, profile: ACCOUNT_PROFILES.customer },
    ...customers.map((person) => ({ person, roleId: null })),
    ...staff,
  ];
  return { rng, catalog, methods, coupons, factory, admin, demoCustomer, orders, reviews, seedAccounts };
}

export function buildSeedDataset(input: SeedDatasetInput): SeedDataset {
  const { now } = input;
  const shop = simulateShop(input);
  const { rng, catalog, orders, reviews, seedAccounts } = shop;
  if (!shop.admin.userId) throw new Error("The admin account has no id.");
  const orderTables = buildOrderTables(orders, shop.admin.userId);
  const stats = productStats(
    catalog.map((product) => product.id),
    unitsSoldByProduct(orders),
    ratingsByProduct(reviews),
  );
  const engagement = { accounts: seedAccounts.map((account) => account.person), orders, factory: shop.factory, demoCustomer: shop.demoCustomer, now };
  return {
    users: buildUserRows(seedAccounts, orders, now),
    staffMembers: buildStaffMemberRows(seedAccounts),
    addresses: buildAddressRows(seedAccounts),
    brands: buildBrandRows(now),
    categories: buildCategoryRows(now),
    collections: buildCollectionRows(now),
    products: buildProductRows(catalog, stats),
    variants: buildVariantRows(catalog),
    inventory: buildInventoryRows(catalog, rng.fork("inventory"), now),
    images: buildImageRows(catalog),
    collectionProducts: buildCollectionProductRows(SEED_PRODUCTS),
    shippingMethods: buildShippingMethodRows(shop.methods, now),
    coupons: buildCouponRows(shop.coupons, redemptionsByCoupon(orders)),
    orders: orderTables.orders,
    orderItems: orderTables.items,
    orderEvents: orderTables.events,
    payments: orderTables.payments,
    reviews: buildReviewRows(reviews),
    newsletterSubscribers: buildNewsletterRows(engagement, rng.fork("newsletter")),
    contactMessages: buildContactRows(engagement, rng.fork("contact")),
  };
}
