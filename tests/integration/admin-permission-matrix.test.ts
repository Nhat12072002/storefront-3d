import { readdirSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendEmail: async () => {},
}));

import { NextRequest } from "next/server";

import * as appearanceActions from "@/actions/admin/appearance";
import * as catalogActions from "@/actions/admin/catalog";
import * as couponActions from "@/actions/admin/coupons";
import * as customerActions from "@/actions/admin/customers";
import * as engagementActions from "@/actions/admin/engagement";
import * as orderActions from "@/actions/admin/orders";
import * as roleActions from "@/actions/admin/roles";
import * as seasonActions from "@/actions/admin/seasons";
import * as userActions from "@/actions/admin/users";
import { GET as exportSubscribers } from "@/app/(admin)/admin/newsletter/export/route";
import { POST as uploadPicture } from "@/app/api/admin/products/[productId]/pictures/route";
import { moneyInputValue } from "@/components/admin/catalog/labels";
import {
  ALL_PERMISSIONS,
  CHANGE_PASSWORD_FIRST_MESSAGE,
  OWNER_ROLE_ID,
  PRODUCT_FIELD_GROUP_NAMES,
  closePermissions,
  legacyRoleFor,
  roleNameKey,
  type Permission,
  type ProductFieldGroup,
} from "@/domain/access";
import { DEFAULT_APPEARANCE, getTemplate, type Appearance } from "@/domain/appearance";
import { DEFAULT_SEASONS, parseSeasonSettings, type SeasonSettings } from "@/domain/seasons";
import type { Prisma } from "@/generated/prisma/client";
import { ContactStatus, DiscountType, OrderStatus, PaymentStatus, ProductStatus, ReviewStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { AUDIT_LIST } from "@/lib/validation/admin/audit";
import {
  categorySchema,
  PRODUCT_LIST,
  picturesSaveSchema,
  productCreateSchema,
  productSheetSchema,
  productStockSchema,
  variantCreateSchema,
} from "@/lib/validation/admin/catalog";
import {
  COUPON_FIELDS,
  COUPON_LIST,
  couponFormSchema,
  NEW_COUPON_VALUES,
  readCouponForm,
  type CouponFieldName,
} from "@/lib/validation/admin/coupons";
import { CUSTOMER_LIST } from "@/lib/validation/admin/customers";
import { MESSAGE_LIST, REVIEW_LIST, SUBSCRIBER_LIST } from "@/lib/validation/admin/engagement";
import {
  ORDER_ACTION_INTENTS,
  ORDER_LIST,
  orderActionSchema,
  type OrderActionIntent,
  type OrderStatuses,
} from "@/lib/validation/admin/orders";
import { roleSheetSchema } from "@/lib/validation/admin/roles";
import { USER_LIST } from "@/lib/validation/admin/users";
import * as adminServices from "@/server/admin";
import * as auditRead from "@/server/admin/access/audit-read";
import * as accessContacts from "@/server/admin/access/contacts";
import * as rolesRead from "@/server/admin/access/roles-read";
import * as rolesWrite from "@/server/admin/access/roles-write";
import * as usersRead from "@/server/admin/access/users-read";
import * as usersWrite from "@/server/admin/access/users-write";
import * as appearanceModule from "@/server/admin/appearance";
import * as catalogModule from "@/server/admin/catalog";
import * as couponsModule from "@/server/admin/coupons";
import * as customersModule from "@/server/admin/customers";
import * as dashboardModule from "@/server/admin/dashboard";
import * as messagesModule from "@/server/admin/messages";
import * as navCountsModule from "@/server/admin/nav-counts";
import * as newsletterModule from "@/server/admin/newsletter";
import * as ordersModule from "@/server/admin/orders";
import * as reviewsModule from "@/server/admin/reviews";
import * as seasonsModule from "@/server/admin/seasons";
import { addCartLine } from "@/server/cart";
import { placeOrder } from "@/server/checkout";
import { APPEARANCE_SETTING_KEY } from "@/server/appearance";
import { SEASONS_SETTING_KEY } from "@/server/seasons";
import type { AccessRequirement, PermissionRequirement } from "@/types/access";
import { IDLE_FORM_STATE, type ActionResult, type FormState } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { checkoutInput, createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, NOT_FOUND_DIGEST, runInRequest } from "./support/request-context";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectForbidden,
  startSession,
  type StaffFixture,
  type StaffOptions,
} from "./support/staff";

/**
 * The permission matrix (spec 7.3): every exported admin action, each step of an order and each field
 * group of the product sheet, every read and write service of the admin, and the two admin route
 * handlers, tried as everyone who must not get through and as the least that must.
 *
 * For each case: a signed-out visitor is sent to sign in; a customer gets 404; staff holding every key
 * but what the case needs is refused (FORBIDDEN, not found, a bare 404, or null from a widget) and
 * the case's target reads as it did; staff holding exactly what it needs gets past the guard; a
 * disabled account holding every key is a signed-out visitor; staff whose password change is due is
 * refused. everythingBut is the strong check: a guard on the wrong key, or on "is staff" only, lets it
 * through. Then the lists: every export of src/actions/admin, the server barrel and the access read and
 * write modules has a case here, or a place on the list of constants and pure helpers.
 *
 * Each case acts on a target of its own (an order in the step's state, a product, a coupon, an
 * account, a role), so a refusal that leaked would show in its `unchanged` snapshot, and the allowed
 * try of one case never moves another's. Staff accounts are made once per key set and shared.
 */

const run = randomBytes(3).toString("hex");
const RUN = run.toUpperCase();
const domain = `itest-matrix-${run}.example`;
const named = (label: string) => `Matrix ${run} ${label}`;

/** Well formed, never saved: a restore that passes the guard answers NOT_FOUND. */
const MISSING_REVISION = "cmatrixmissingrevision0000";
const SUPPORT_ROLE_ID = "role-support";
/** Colours of the seeded catalogue that no fixture product uses, so a variant can be added in them. */
const NEW_COLOR = "stone";
const CREATE_COLOR = "walnut";
const ORIGIN = "http://localhost:3000";
const HOST = "localhost:3000";
const SIGN_IN_REDIRECT = /^NEXT_REDIRECT;(push|replace);\/account\/sign-in/;
const PASSWORD_REDIRECT = /^NEXT_REDIRECT;(push|replace);\/account\/settings\?password=required/;

// ───────────────────────────── Cases ─────────────────────────────

/**
 * - action: a Server Action. Refused staff get FORBIDDEN (or the form's refusal) and a refresh of the
 *   page, never a tag expiry.
 * - service: a write service. Refused staff get FORBIDDEN, as the action would pass it on.
 * - read: a render service. Refused staff get not found, as a customer does.
 * - widget: a read for a part of a page others may also open (the store's preview, a role's members).
 *   It never refuses: it answers null to anyone who may not see it.
 * - route: a route handler. Everyone refused gets its bare 404.
 */
type GuardKind = "action" | "service" | "read" | "widget" | "route";

interface GuardCase {
  /** The export's name, or "changeOrderAction:refund", "saveProductAction:price". */
  name: string;
  kind: GuardKind;
  /** "none": endAppearancePreviewAction and endAppearancePreview, which only ever take away. */
  needs: AccessRequirement | "none";
  run: (fx: MatrixFixtures) => Promise<unknown>;
  /** The try for staff with exactly what it needs, when `run` would end in a redirect or write the store's settings. */
  allowed?: (fx: MatrixFixtures) => Promise<unknown>;
  /** DB snapshot of what it would touch, read before and after each refused try: it must read the same. */
  unchanged?: (fx: MatrixFixtures) => Promise<unknown>;
  /**
   * A field group of the product sheet. Refused staff hold another group's key, so they get past the
   * action's door; the save then writes nothing of this group. Staff with exactly its key change it.
   */
  lockedGroup?: true;
  /**
   * The allowed try must succeed, not only get past the first guard: an order step's service checks
   * the step's own key after the order's state, and a sheet save works out its groups after parsing,
   * so only a success proves the key was enough.
   */
  succeeds?: true;
  /** A route's answer to staff with exactly what it needs (200 unless said otherwise). */
  allowedStatus?: number;
  /** Before each try, with the account making it (a widget's own draft). */
  prepare?: (fx: MatrixFixtures, account: { id: string } | null) => Promise<void>;
}

interface OrderRef {
  id: string;
  number: string;
}

interface ProductRef {
  id: string;
  slug: string;
  variantIds: string[];
}

/** One order per step, brought to the state where the step is open (spec 2.5). */
interface IntentRow {
  label: string;
  intent: OrderActionIntent;
  needs: PermissionRequirement;
  /** The steps an Owner takes first. */
  before: readonly OrderActionIntent[];
  /** A demo order still waiting for its payment. */
  unpaid?: true;
}

const TO_DELIVERED: readonly OrderActionIntent[] = [
  "startPacking",
  "markPacked",
  "ship",
  "markInTransit",
  "markOutForDelivery",
  "markDelivered",
];

const INTENT_ROWS: readonly IntentRow[] = [
  { label: "startPacking", intent: "startPacking", needs: "orders.fulfil", before: [] },
  { label: "markPacked", intent: "markPacked", needs: "orders.fulfil", before: TO_DELIVERED.slice(0, 1) },
  { label: "ship", intent: "ship", needs: "orders.fulfil", before: TO_DELIVERED.slice(0, 2) },
  { label: "markInTransit", intent: "markInTransit", needs: "orders.fulfil", before: TO_DELIVERED.slice(0, 3) },
  { label: "markOutForDelivery", intent: "markOutForDelivery", needs: "orders.fulfil", before: TO_DELIVERED.slice(0, 4) },
  { label: "markDelivered", intent: "markDelivered", needs: "orders.fulfil", before: TO_DELIVERED.slice(0, 5) },
  { label: "markReturned", intent: "markReturned", needs: "orders.fulfil", before: TO_DELIVERED },
  { label: "markPaid", intent: "markPaid", needs: "orders.mark_paid", before: [], unpaid: true },
  { label: "refund", intent: "refund", needs: "orders.refund", before: TO_DELIVERED },
  { label: "cancel (unpaid)", intent: "cancel", needs: "orders.cancel", before: [], unpaid: true },
  // Cancelling a captured payment refunds it: both keys.
  { label: "cancel (paid)", intent: "cancel", needs: { allOf: ["orders.cancel", "orders.refund"] }, before: [] },
];

/** What opens each group of the product sheet (spec 2.6). */
const GROUP_NEEDS: Readonly<Record<ProductFieldGroup, PermissionRequirement>> = {
  content: "products.edit",
  price: "products.price",
  stock: "products.stock",
  status: { anyOf: ["products.publish", "products.archive"] },
};

const ORDER_KEYS = ["step", "stepService", "ship", "note"] as const;
type OrderKey = (typeof ORDER_KEYS)[number] | `intent:${string}`;

const PRODUCT_KEYS = [
  "save",
  "saveService",
  "stock",
  "stockService",
  "archive",
  "archiveService",
  "variant",
  "variantService",
  "pictures",
  "sheet",
  ...PRODUCT_FIELD_GROUP_NAMES.map((group) => `group:${group}` as const),
] as const;
type ProductKey = (typeof PRODUCT_KEYS)[number];

const COUPON_KEYS = ["update", "disable", "remove", "updateService", "disableService", "removeService", "sheet"] as const;
const MESSAGE_KEYS = ["status", "statusService", "read", "readService", "detail"] as const;
const CUSTOMER_KEYS = ["signOut", "signOutService", "sheet"] as const;
const ACCOUNT_KEYS = [
  "role",
  "roleService",
  "disable",
  "disableService",
  "enable",
  "reset",
  "resetService",
  "signOut",
  "signOutService",
  "remove",
  "removeService",
  "sheet",
] as const;
const ROLE_KEYS = ["update", "updateService", "remove", "removeService", "sheet"] as const;

interface MatrixFixtures {
  commerce: CommerceFixture;
  owner: StaffFixture;
  /** The fixture's brand and category, which the products made here use. */
  catalog: { brandId: string; categoryId: string };
  /** The customer who tries every case. */
  customer: { id: string };
  orders: Record<OrderKey, OrderRef>;
  products: Record<ProductKey, ProductRef>;
  categories: { doomed: string; doomedService: string };
  coupons: Record<(typeof COUPON_KEYS)[number], string>;
  reviews: { action: string; service: string };
  messages: Record<(typeof MESSAGE_KEYS)[number], string>;
  subscribers: { action: string; service: string };
  /** Customers the customer actions act on (never the customer who tries the cases). */
  customers: Record<(typeof CUSTOMER_KEYS)[number], string>;
  /** Accounts the users actions act on. "role" and "roleService" hold `roles.usersView`; "enable" is disabled. */
  accounts: Record<(typeof ACCOUNT_KEYS)[number], { id: string; email: string }>;
  /** `usersView`: users.view alone, strictly below everyone who may assign roles. The others: roles.view alone. */
  roles: Record<(typeof ROLE_KEYS)[number] | "usersView", string>;
  revisionId: string;
  seasons: SeasonSettings;
}

// ───────────────────────────── Helpers ─────────────────────────────

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

function json(appearance: Appearance): string {
  return JSON.stringify(appearance);
}

/** A theme below AA: a save that gets past the guard is refused before it writes. */
function fadedAppearance(): Appearance {
  const faded = structuredClone(getTemplate("bright-gallery").appearance);
  faded.colors.inkMuted = "#c9c8c2";
  faded.colors.blueprint = "#f0a090";
  return faded;
}

async function appearanceRecords() {
  const [setting, revisions, drafts] = await Promise.all([
    db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY }, select: { value: true, updatedAt: true } }),
    db.appearanceRevision.count(),
    db.appearanceDraft.findMany({ orderBy: { userId: "asc" }, select: { userId: true, updatedAt: true } }),
  ]);
  return { setting, revisions, drafts };
}

const seasonsRecord = () => db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY }, select: { value: true, updatedAt: true } });

async function statusesOf(orderId: string): Promise<OrderStatuses> {
  const { status, paymentStatus, fulfillmentStatus } = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { status: true, paymentStatus: true, fulfillmentStatus: true },
  });
  return { status, paymentStatus, fulfillmentStatus };
}

/** Everything a step could have changed on the order. */
async function orderFootprint(orderId: string) {
  return {
    statuses: await statusesOf(orderId),
    payments: await db.payment.findMany({ where: { orderId }, orderBy: { createdAt: "asc" }, select: { status: true } }),
    events: await db.orderEvent.count({ where: { orderId } }),
  };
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

async function storedProduct(productId: string) {
  return {
    product: await db.product.findUniqueOrThrow({
      where: { id: productId },
      select: { tagline: true, basePrice: true, status: true, publishedAt: true },
    }),
    variants: await db.productVariant.count({ where: { productId } }),
    shelf: await shelf(productId),
  };
}

/** What a save writes of `group`, as stored. */
async function groupState(group: ProductFieldGroup, productId: string): Promise<unknown> {
  if (group === "stock") return shelf(productId);
  const product = await db.product.findUniqueOrThrow({
    where: { id: productId },
    select: { tagline: true, basePrice: true, status: true },
  });
  if (group === "content") return product.tagline;
  if (group === "price") return product.basePrice;
  return product.status;
}

const VARIANT_FIELDS = ["id", "sku", "price", "compareAtPrice", "stock", "stockWas"] as const;
type VariantRow = Record<(typeof VARIANT_FIELDS)[number], string>;

/** The sheet as the browser posts it: every field, locked ones included, with `change` applied. */
interface PostedSheet {
  fields: Record<string, string>;
  isFeatured: boolean;
  collectionIds: string[];
  variants: VariantRow[];
}

interface SheetChange {
  fields?: Record<string, string>;
  variant?: (variant: adminServices.AdminVariantRow) => Partial<VariantRow>;
}

function postedSheet(sheet: adminServices.AdminProductSheet, change: SheetChange = {}): PostedSheet {
  return {
    fields: {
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
      ...change.fields,
    },
    isFeatured: sheet.isFeatured,
    collectionIds: sheet.collectionIds,
    variants: sheet.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      price: moneyInputValue(variant.price),
      compareAtPrice: moneyInputValue(variant.compareAtPrice),
      stock: String(variant.stock),
      stockWas: String(variant.stock),
      ...change.variant?.(variant),
    })),
  };
}

function sheetFormData(posted: PostedSheet): FormData {
  const form = formOf(posted.fields);
  if (posted.isFeatured) form.set("isFeatured", "on");
  for (const id of posted.collectionIds) form.append("collectionIds", id);
  for (const variant of posted.variants) {
    for (const field of VARIANT_FIELDS) form.append(`variants.${field}`, variant[field]);
  }
  return form;
}

/** The sheet as the action hands it to the service, parsed. */
function sheetInput(posted: PostedSheet) {
  return productSheetSchema.parse({
    ...posted.fields,
    isFeatured: posted.isFeatured,
    collectionIds: posted.collectionIds,
    variants: posted.variants,
    specs: [],
    faqs: [],
    params: {},
  });
}

/** Each group's change: a value its holder may write and nobody else may. */
let edits = 0;
const GROUP_CHANGES: Readonly<Record<ProductFieldGroup, (sheet: adminServices.AdminProductSheet) => SheetChange>> = {
  content: () => ({ fields: { tagline: `Matrix tagline ${(edits += 1)}` } }),
  price: (sheet) => ({ fields: { basePrice: moneyInputValue(sheet.basePrice + 100) } }),
  stock: () => ({ variant: (variant) => ({ stock: String(variant.stock + 1) }) }),
  status: (sheet) => ({ fields: { status: sheet.status === ProductStatus.ACTIVE ? ProductStatus.DRAFT : ProductStatus.ACTIVE } }),
};

/** Every group changed at once: a leak in any group shows. */
function everyGroupChanged(sheet: adminServices.AdminProductSheet): SheetChange {
  return {
    fields: {
      ...GROUP_CHANGES.content(sheet).fields,
      ...GROUP_CHANGES.price(sheet).fields,
      ...GROUP_CHANGES.status(sheet).fields,
    },
    variant: GROUP_CHANGES.stock(sheet).variant,
  };
}

async function sheetOf(fx: MatrixFixtures, productId: string): Promise<adminServices.AdminProductSheet> {
  const sheet = await asAccount(fx.owner, () => adminServices.getAdminProductSheet(productId));
  if (!sheet) throw new Error(`No sheet for ${productId}`);
  return sheet;
}

/** The stock form as the browser posts it: each variant one more than on the shelf now. */
async function stockRows(productId: string): Promise<Record<"id" | "stock" | "stockWas", string>[]> {
  const variants = await db.productVariant.findMany({
    where: { productId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, inventory: { select: { quantity: true } } },
  });
  return variants.map(({ id, inventory }) => {
    const units = inventory?.quantity ?? 0;
    return { id, stock: String(units + 1), stockWas: String(units) };
  });
}

function stockFormData(rows: readonly Record<"id" | "stock" | "stockWas", string>[]): FormData {
  const form = new FormData();
  for (const row of rows) {
    form.append("variants.id", row.id);
    form.append("variants.stock", row.stock);
    form.append("variants.stockWas", row.stockWas);
  }
  return form;
}

const guardSlug = (fx: MatrixFixtures, label: string) => `itest-${fx.commerce.run}-matrix-${label}`;

function createFields(fx: MatrixFixtures, slug: string): Record<string, string> {
  return {
    name: named("New product"),
    slug,
    brandId: fx.catalog.brandId,
    categoryId: fx.catalog.categoryId,
    family: "over-ear",
    basePrice: "249",
    colorKey: CREATE_COLOR,
    sku: `ITEST-${RUN}-MX-NEW`,
    stock: "7",
  };
}

function categoryFields(fx: MatrixFixtures, label: string): Record<string, string> {
  return {
    categoryId: "",
    name: named(`Category ${label}`),
    slug: guardSlug(fx, `category-${label}`),
    description: "Created by the permission matrix.",
    position: "94",
    parentId: "",
    imageUrl: "",
  };
}

const PICTURES_INPUT = { fingerprint: "0".repeat(64), pictures: [{ slot: "graphite-hero", sha256: "0".repeat(64) }] };

function uploadRequest(productId: string, type = "image/webp"): NextRequest {
  const headers = new Headers({ "x-forwarded-host": HOST, "content-type": type, origin: ORIGIN });
  return new NextRequest(`${ORIGIN}/api/admin/products/${productId}/pictures`, {
    method: "POST",
    headers,
    body: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
  });
}

/** The export of this run's subscribers only. */
function exportRequest(fx: MatrixFixtures): NextRequest {
  return new NextRequest(`http://localhost/admin/newsletter/export?q=${encodeURIComponent(`itest-${fx.commerce.run}.example`)}`);
}

const couponCode = (suffix: string) => `MX${RUN}${suffix}`;

/** The coupon form as posted: the new-coupon defaults with these fields changed. */
function couponForm(fields: Partial<Record<CouponFieldName, string>>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...NEW_COUPON_VALUES, ...fields })) {
    // An unchecked switch is not posted at all.
    if (name === COUPON_FIELDS.isActive && value !== "on") continue;
    form.set(name, value);
  }
  return form;
}

function couponInput(suffix: string, value: string) {
  return couponFormSchema.parse(readCouponForm(couponForm({ code: couponCode(suffix), "discount.value": value })).input);
}

const couponState = (id: string) => db.coupon.findUnique({ where: { id }, select: { code: true, value: true, isActive: true } });

interface RoleFields {
  name: string;
  description?: string;
  permissions: readonly string[];
  version?: number;
}

/** The role sheet as the editor posts it. */
function roleForm(fields: RoleFields): FormData {
  const form = new FormData();
  form.set("name", fields.name);
  form.set("description", fields.description ?? "");
  for (const key of fields.permissions) form.append("permissions", key);
  form.set("version", String(fields.version ?? 0));
  form.set("fromRoleId", "");
  form.set("returnTo", "");
  form.set("currentPassword", "");
  return form;
}

function roleInput(fields: RoleFields) {
  return roleSheetSchema.parse({
    name: fields.name,
    description: fields.description ?? "",
    permissions: [...fields.permissions],
    version: String(fields.version ?? 0),
    fromRoleId: "",
    returnTo: "",
    currentPassword: "",
  });
}

const roleState = (roleId: string) =>
  db.staffRole.findUnique({ where: { id: roleId }, select: { name: true, description: true, permissions: true, version: true } });
const roleCount = (label: string) => db.staffRole.count({ where: { nameKey: roleNameKey(named(label)) } });

const accountState = (userId: string) =>
  db.user.findUnique({
    where: { id: userId },
    select: { disabledAt: true, passwordHash: true, staffMembership: { select: { roleId: true } } },
  });
const accountCount = (label: string) => db.user.count({ where: { email: `${label}@${domain}` } });
const sessionCount = (userId: string) => db.session.count({ where: { userId } });

function newAccountForm(label: string): FormData {
  return formOf({
    firstName: "New",
    lastName: `${label}-${run}`,
    email: `${label}@${domain}`,
    roleId: "",
    passwordMode: "generate",
    password: "",
    passwordConfirm: "",
    currentPassword: "",
  });
}

/** A step as the order sheet sends it, with the statuses the order is in now. */
async function stepInput(orderId: string, intent: OrderActionIntent) {
  return {
    orderId,
    intent,
    expected: await statusesOf(orderId),
    reason: "Tried by the permission matrix.",
    carrier: intent === "ship" ? "Matrix Freight" : null,
  };
}

async function shipForm(orderId: string): Promise<FormData> {
  const shown = await statusesOf(orderId);
  return formOf({
    orderId,
    expectedStatus: shown.status,
    expectedPaymentStatus: shown.paymentStatus,
    expectedFulfillmentStatus: shown.fulfillmentStatus,
    carrier: "Matrix Freight",
    trackingNumber: "MX1",
  });
}

// ───────────────────────────── The cases ─────────────────────────────

const appearanceCases: GuardCase[] = [
  {
    name: "saveAppearanceAction",
    kind: "action",
    needs: "appearance.edit",
    run: () => appearanceActions.saveAppearanceAction({ appearance: json(DEFAULT_APPEARANCE), note: "Matrix" }),
    // Not a real save: the store's look is shared with every suite of the run.
    allowed: () => appearanceActions.saveAppearanceAction({ appearance: "{", note: "" }),
    unchanged: appearanceRecords,
  },
  {
    name: "restoreAppearanceRevisionAction",
    kind: "action",
    needs: "appearance.edit",
    run: (fx) => appearanceActions.restoreAppearanceRevisionAction(fx.revisionId),
    allowed: () => appearanceActions.restoreAppearanceRevisionAction(MISSING_REVISION),
    unchanged: appearanceRecords,
  },
  {
    name: "startAppearancePreviewAction",
    kind: "action",
    needs: "appearance.edit",
    run: () => appearanceActions.startAppearancePreviewAction(json(DEFAULT_APPEARANCE)),
    unchanged: appearanceRecords,
  },
  { name: "endAppearancePreviewAction", kind: "action", needs: "none", run: () => appearanceActions.endAppearancePreviewAction() },
  {
    name: "saveAppearance",
    kind: "service",
    needs: "appearance.edit",
    run: () => adminServices.saveAppearance(DEFAULT_APPEARANCE, "Matrix"),
    allowed: () => adminServices.saveAppearance(fadedAppearance(), "Matrix"),
    unchanged: appearanceRecords,
  },
  {
    name: "restoreAppearanceRevision",
    kind: "service",
    needs: "appearance.edit",
    run: (fx) => adminServices.restoreAppearanceRevision(fx.revisionId),
    allowed: () => adminServices.restoreAppearanceRevision(MISSING_REVISION),
    unchanged: appearanceRecords,
  },
  {
    name: "saveAppearanceDraft",
    kind: "service",
    needs: "appearance.edit",
    run: () => adminServices.saveAppearanceDraft(DEFAULT_APPEARANCE),
    unchanged: appearanceRecords,
  },
  { name: "endAppearancePreview", kind: "service", needs: "none", run: () => adminServices.endAppearancePreview() },
  { name: "getAdminAppearance", kind: "read", needs: "appearance.view", run: () => adminServices.getAdminAppearance() },
  {
    name: "getAppearancePreview",
    kind: "widget",
    needs: "appearance.edit",
    run: () => adminServices.getAppearancePreview(),
    // Everyone who tries has a draft of their own: only the key decides whether it shows.
    prepare: async (_fx, account) => {
      if (!account) return;
      const value = DEFAULT_APPEARANCE as unknown as Prisma.InputJsonObject;
      await db.appearanceDraft.upsert({ where: { userId: account.id }, create: { userId: account.id, value }, update: { value } });
    },
  },
];

const seasonCases: GuardCase[] = [
  {
    name: "saveSeasonsAction",
    kind: "action",
    needs: "seasons.edit",
    run: (fx) => seasonActions.saveSeasonsAction(JSON.stringify(fx.seasons)),
    allowed: () => seasonActions.saveSeasonsAction("{"),
    unchanged: seasonsRecord,
  },
  {
    name: "saveSeasons",
    kind: "service",
    needs: "seasons.edit",
    // The seasons as stored: the allowed save writes them back (afterAll restores the row).
    run: (fx) => adminServices.saveSeasons(fx.seasons),
    unchanged: seasonsRecord,
  },
  { name: "getAdminSeasons", kind: "read", needs: "seasons.view", run: () => adminServices.getAdminSeasons() },
];

const engagementCases: GuardCase[] = [
  {
    name: "setReviewStatusAction",
    kind: "action",
    needs: "reviews.moderate",
    run: (fx) => engagementActions.setReviewStatusAction({ reviewId: fx.reviews.action, status: ReviewStatus.PUBLISHED }),
    unchanged: (fx) => db.review.findUnique({ where: { id: fx.reviews.action }, select: { status: true } }),
  },
  {
    name: "setReviewStatus",
    kind: "service",
    needs: "reviews.moderate",
    run: (fx) => adminServices.setReviewStatus({ reviewId: fx.reviews.service, status: ReviewStatus.REJECTED }),
    unchanged: (fx) => db.review.findUnique({ where: { id: fx.reviews.service }, select: { status: true } }),
  },
  { name: "listAdminReviews", kind: "read", needs: "reviews.view", run: () => adminServices.listAdminReviews(REVIEW_LIST.parse({})) },
  { name: "countPendingReviews", kind: "read", needs: "reviews.view", run: () => adminServices.countPendingReviews() },
  {
    name: "setMessageStatusAction",
    kind: "action",
    needs: "messages.manage",
    run: (fx) => engagementActions.setMessageStatusAction({ messageId: fx.messages.status, status: ContactStatus.ARCHIVED }),
    unchanged: (fx) => db.contactMessage.findUnique({ where: { id: fx.messages.status }, select: { status: true } }),
  },
  {
    name: "setMessageStatus",
    kind: "service",
    needs: "messages.manage",
    run: (fx) => adminServices.setMessageStatus({ messageId: fx.messages.statusService, status: ContactStatus.ARCHIVED }),
    unchanged: (fx) => db.contactMessage.findUnique({ where: { id: fx.messages.statusService }, select: { status: true } }),
  },
  {
    name: "markMessageReadAction",
    kind: "action",
    needs: "messages.manage",
    run: (fx) => engagementActions.markMessageReadAction(fx.messages.read),
    unchanged: (fx) => db.contactMessage.findUnique({ where: { id: fx.messages.read }, select: { status: true } }),
  },
  {
    name: "markMessageRead",
    kind: "service",
    needs: "messages.manage",
    run: (fx) => adminServices.markMessageRead(fx.messages.readService),
    unchanged: (fx) => db.contactMessage.findUnique({ where: { id: fx.messages.readService }, select: { status: true } }),
  },
  { name: "listAdminMessages", kind: "read", needs: "messages.view", run: () => adminServices.listAdminMessages(MESSAGE_LIST.parse({})) },
  { name: "countNewMessages", kind: "read", needs: "messages.view", run: () => adminServices.countNewMessages() },
  { name: "getAdminMessage", kind: "read", needs: "messages.view", run: (fx) => adminServices.getAdminMessage(fx.messages.detail) },
  {
    name: "removeNewsletterSubscriberAction",
    kind: "action",
    needs: "newsletter.manage",
    run: (fx) => engagementActions.removeNewsletterSubscriberAction(fx.subscribers.action),
    unchanged: (fx) => db.newsletterSubscriber.count({ where: { id: fx.subscribers.action } }),
  },
  {
    name: "removeNewsletterSubscriber",
    kind: "service",
    needs: "newsletter.manage",
    run: (fx) => adminServices.removeNewsletterSubscriber(fx.subscribers.service),
    unchanged: (fx) => db.newsletterSubscriber.count({ where: { id: fx.subscribers.service } }),
  },
  {
    name: "listNewsletterSubscribers",
    kind: "read",
    needs: "newsletter.view",
    run: () => adminServices.listNewsletterSubscribers(SUBSCRIBER_LIST.parse({ q: run })),
  },
  { name: "getNewsletterFigures", kind: "read", needs: "newsletter.view", run: () => adminServices.getNewsletterFigures() },
  {
    name: "listNewsletterSubscribersForExport",
    kind: "read",
    needs: "newsletter.export",
    run: () => adminServices.listNewsletterSubscribersForExport(SUBSCRIBER_LIST.parse({ q: run })),
  },
  {
    name: "GET /admin/newsletter/export",
    kind: "route",
    needs: "newsletter.export",
    run: (fx) => exportSubscribers(exportRequest(fx)),
    unchanged: () => db.accessEvent.count({ where: { action: "data.exported" } }),
  },
];

const orderCases: GuardCase[] = [
  {
    name: "changeOrderAction",
    kind: "action",
    needs: adminServices.ORDER_STEP_REQUIREMENT,
    run: async (fx) => orderActions.changeOrderAction(await stepInput(fx.orders.step.id, "startPacking")),
    unchanged: (fx) => orderFootprint(fx.orders.step.id),
  },
  ...INTENT_ROWS.map(
    (row): GuardCase => ({
      name: `changeOrderAction:${row.label}`,
      kind: "action",
      needs: row.needs,
      succeeds: true,
      run: async (fx) => orderActions.changeOrderAction(await stepInput(fx.orders[`intent:${row.label}`].id, row.intent)),
      unchanged: (fx) => orderFootprint(fx.orders[`intent:${row.label}`].id),
    }),
  ),
  {
    name: "changeAdminOrder",
    kind: "service",
    needs: adminServices.ORDER_STEP_REQUIREMENT,
    run: async (fx) => adminServices.changeAdminOrder(orderActionSchema.parse(await stepInput(fx.orders.stepService.id, "startPacking"))),
    unchanged: (fx) => orderFootprint(fx.orders.stepService.id),
  },
  {
    name: "shipOrderAction",
    kind: "action",
    needs: "orders.fulfil",
    run: async (fx) => orderActions.shipOrderAction(IDLE_FORM_STATE, await shipForm(fx.orders.ship.id)),
    unchanged: (fx) => orderFootprint(fx.orders.ship.id),
  },
  {
    name: "addOrderNoteAction",
    kind: "action",
    needs: "orders.note",
    run: (fx) => orderActions.addOrderNoteAction(IDLE_FORM_STATE, formOf({ orderId: fx.orders.note.id, note: "Matrix note." })),
    unchanged: (fx) => orderFootprint(fx.orders.note.id),
  },
  {
    name: "addAdminOrderNote",
    kind: "service",
    needs: "orders.note",
    run: (fx) => adminServices.addAdminOrderNote({ orderId: fx.orders.note.id, note: "Matrix service note." }),
    unchanged: (fx) => orderFootprint(fx.orders.note.id),
  },
  {
    name: "listAdminOrders",
    kind: "read",
    needs: "orders.view",
    run: (fx) => adminServices.listAdminOrders(ORDER_LIST.parse({ q: fx.commerce.run })),
  },
  { name: "getAdminOrderSheet", kind: "read", needs: "orders.view", run: (fx) => adminServices.getAdminOrderSheet(fx.orders.note.id) },
];

const catalogCases: GuardCase[] = [
  {
    name: "createProductAction",
    kind: "action",
    needs: "products.create",
    run: (fx) => catalogActions.createProductAction(IDLE_FORM_STATE, formOf(createFields(fx, guardSlug(fx, "new")))),
    // A slug another product uses: the service checks it, so the try gets past both guards without a redirect.
    allowed: (fx) => catalogActions.createProductAction(IDLE_FORM_STATE, formOf(createFields(fx, fx.products.sheet.slug))),
    unchanged: (fx) => db.product.count({ where: { slug: guardSlug(fx, "new") } }),
  },
  {
    name: "createProduct",
    kind: "service",
    needs: "products.create",
    run: (fx) => adminServices.createProduct(productCreateSchema.parse({ ...createFields(fx, guardSlug(fx, "new-service")), params: {} })),
    allowed: (fx) => adminServices.createProduct(productCreateSchema.parse({ ...createFields(fx, fx.products.sheet.slug), params: {} })),
    unchanged: (fx) => db.product.count({ where: { slug: guardSlug(fx, "new-service") } }),
  },
  {
    name: "saveProductAction",
    kind: "action",
    needs: adminServices.SAVE_PRODUCT_REQUIREMENT,
    succeeds: true,
    run: async (fx) => {
      const sheet = await sheetOf(fx, fx.products.save.id);
      return catalogActions.saveProductAction(sheet.id, IDLE_FORM_STATE, sheetFormData(postedSheet(sheet, everyGroupChanged(sheet))));
    },
    unchanged: (fx) => storedProduct(fx.products.save.id),
  },
  ...PRODUCT_FIELD_GROUP_NAMES.map(
    (group): GuardCase => ({
      name: `saveProductAction:${group}`,
      kind: "action",
      needs: GROUP_NEEDS[group],
      lockedGroup: true,
      run: async (fx) => {
        const sheet = await sheetOf(fx, fx.products[`group:${group}`].id);
        return catalogActions.saveProductAction(sheet.id, IDLE_FORM_STATE, sheetFormData(postedSheet(sheet, GROUP_CHANGES[group](sheet))));
      },
      unchanged: (fx) => groupState(group, fx.products[`group:${group}`].id),
    }),
  ),
  {
    name: "saveProduct",
    kind: "service",
    needs: adminServices.SAVE_PRODUCT_REQUIREMENT,
    succeeds: true,
    run: async (fx) => {
      const sheet = await sheetOf(fx, fx.products.saveService.id);
      return adminServices.saveProduct(sheet.id, sheetInput(postedSheet(sheet, everyGroupChanged(sheet))));
    },
    unchanged: (fx) => storedProduct(fx.products.saveService.id),
  },
  {
    name: "saveProductStockAction",
    kind: "action",
    needs: "products.stock",
    run: async (fx) =>
      catalogActions.saveProductStockAction(fx.products.stock.id, IDLE_FORM_STATE, stockFormData(await stockRows(fx.products.stock.id))),
    unchanged: (fx) => shelf(fx.products.stock.id),
  },
  {
    name: "saveProductStock",
    kind: "service",
    needs: "products.stock",
    run: async (fx) =>
      adminServices.saveProductStock(
        fx.products.stockService.id,
        productStockSchema.parse({ variants: await stockRows(fx.products.stockService.id) }).variants,
      ),
    unchanged: (fx) => shelf(fx.products.stockService.id),
  },
  {
    name: "archiveProductAction",
    kind: "action",
    needs: "products.archive",
    run: (fx) => catalogActions.archiveProductAction(fx.products.archive.id),
    unchanged: (fx) => storedProduct(fx.products.archive.id),
  },
  {
    name: "archiveProduct",
    kind: "service",
    needs: "products.archive",
    run: (fx) => adminServices.archiveProduct(fx.products.archiveService.id),
    unchanged: (fx) => storedProduct(fx.products.archiveService.id),
  },
  {
    name: "addVariantAction",
    kind: "action",
    needs: "products.edit",
    run: (fx) =>
      catalogActions.addVariantAction(
        fx.products.variant.id,
        IDLE_FORM_STATE,
        formOf({ colorKey: NEW_COLOR, finish: "", size: "", sku: `ITEST-${RUN}-MX-VARIANT`, price: "", stock: "0" }),
      ),
    unchanged: (fx) => storedProduct(fx.products.variant.id),
  },
  {
    name: "addProductVariant",
    kind: "service",
    needs: "products.edit",
    run: (fx) =>
      adminServices.addProductVariant(
        fx.products.variantService.id,
        variantCreateSchema.parse({ colorKey: NEW_COLOR, finish: "", size: "", sku: `ITEST-${RUN}-MX-VARIANT-S`, price: "", stock: "0" }),
      ),
    unchanged: (fx) => storedProduct(fx.products.variantService.id),
  },
  {
    name: "saveCategoryAction",
    kind: "action",
    needs: "categories.manage",
    run: (fx) => catalogActions.saveCategoryAction(IDLE_FORM_STATE, formOf(categoryFields(fx, "action"))),
    unchanged: (fx) => db.productCategory.count({ where: { slug: guardSlug(fx, "category-action") } }),
  },
  {
    name: "saveCategory",
    kind: "service",
    needs: "categories.manage",
    run: (fx) => adminServices.saveCategory(categorySchema.parse(categoryFields(fx, "service"))),
    unchanged: (fx) => db.productCategory.count({ where: { slug: guardSlug(fx, "category-service") } }),
  },
  {
    name: "deleteCategoryAction",
    kind: "action",
    needs: "categories.manage",
    run: (fx) => catalogActions.deleteCategoryAction(fx.categories.doomed),
    unchanged: (fx) => db.productCategory.count({ where: { id: fx.categories.doomed } }),
  },
  {
    name: "deleteCategory",
    kind: "service",
    needs: "categories.manage",
    run: (fx) => adminServices.deleteCategory(fx.categories.doomedService),
    unchanged: (fx) => db.productCategory.count({ where: { id: fx.categories.doomedService } }),
  },
  {
    name: "savePicturesAction",
    kind: "action",
    needs: "products.pictures",
    run: (fx) => catalogActions.savePicturesAction(fx.products.pictures.id, PICTURES_INPUT),
    unchanged: (fx) => db.productImage.count({ where: { productId: fx.products.pictures.id } }),
  },
  {
    name: "savePictures",
    kind: "service",
    needs: "products.pictures",
    run: (fx) => adminServices.savePictures(fx.products.pictures.id, picturesSaveSchema.parse(PICTURES_INPUT)),
    unchanged: (fx) => db.productImage.count({ where: { productId: fx.products.pictures.id } }),
  },
  {
    name: "storeRenderedPicture",
    kind: "service",
    needs: "products.pictures",
    run: (fx) => adminServices.storeRenderedPicture(fx.products.pictures.id, "image/webp", new Uint8Array([0x52, 0x49, 0x46, 0x46])),
    unchanged: (fx) => db.productMedia.count({ where: { productId: fx.products.pictures.id } }),
  },
  {
    name: "POST /api/admin/products/[productId]/pictures",
    kind: "route",
    needs: "products.pictures",
    run: (fx) => uploadPicture(uploadRequest(fx.products.pictures.id), { params: Promise.resolve({ productId: fx.products.pictures.id }) }),
    // Past the permission, the next check answers: a type the route does not take.
    allowed: (fx) =>
      uploadPicture(uploadRequest(fx.products.pictures.id, "text/plain"), {
        params: Promise.resolve({ productId: fx.products.pictures.id }),
      }),
    allowedStatus: 415,
    unchanged: (fx) => db.productMedia.count({ where: { productId: fx.products.pictures.id } }),
  },
  {
    name: "listAdminProducts",
    kind: "read",
    needs: "products.view",
    run: () => adminServices.listAdminProducts(PRODUCT_LIST.parse({ q: run })),
  },
  { name: "getProductListFilterOptions", kind: "read", needs: "products.view", run: () => adminServices.getProductListFilterOptions() },
  { name: "getAdminProductSheet", kind: "read", needs: "products.view", run: (fx) => adminServices.getAdminProductSheet(fx.products.sheet.id) },
  // The product sheet reads it too, so its own key is products.view; /admin/products/new checks products.create itself.
  { name: "getAdminProductFormOptions", kind: "read", needs: "products.view", run: () => adminServices.getAdminProductFormOptions() },
  { name: "listAdminCategories", kind: "read", needs: "categories.view", run: () => adminServices.listAdminCategories() },
];

const couponCases: GuardCase[] = [
  {
    name: "createCouponAction",
    kind: "action",
    needs: "coupons.manage",
    run: () => couponActions.createCouponAction(IDLE_FORM_STATE, couponForm({ code: couponCode("NEW"), "discount.value": "10" })),
    // A valid form would end in the redirect to the new coupon: an invalid one answers.
    allowed: () => couponActions.createCouponAction(IDLE_FORM_STATE, couponForm({ code: "", "discount.value": "10" })),
    unchanged: () => db.coupon.count({ where: { code: couponCode("NEW") } }),
  },
  {
    name: "updateCouponAction",
    kind: "action",
    needs: "coupons.manage",
    run: (fx) =>
      couponActions.updateCouponAction(fx.coupons.update, IDLE_FORM_STATE, couponForm({ code: couponCode("UPDATE"), "discount.value": "50" })),
    unchanged: (fx) => couponState(fx.coupons.update),
  },
  {
    name: "disableCouponAction",
    kind: "action",
    needs: "coupons.manage",
    run: (fx) => couponActions.disableCouponAction(fx.coupons.disable),
    unchanged: (fx) => couponState(fx.coupons.disable),
  },
  {
    name: "deleteCouponAction",
    kind: "action",
    needs: "coupons.manage",
    run: (fx) => couponActions.deleteCouponAction(fx.coupons.remove),
    unchanged: (fx) => couponState(fx.coupons.remove),
  },
  {
    name: "createCoupon",
    kind: "service",
    needs: "coupons.manage",
    run: () => adminServices.createCoupon(couponInput("NEWSERVICE", "10")),
    unchanged: () => db.coupon.count({ where: { code: couponCode("NEWSERVICE") } }),
  },
  {
    name: "updateCoupon",
    kind: "service",
    needs: "coupons.manage",
    run: (fx) => adminServices.updateCoupon(fx.coupons.updateService, couponInput("UPDATESERVICE", "60")),
    unchanged: (fx) => couponState(fx.coupons.updateService),
  },
  {
    name: "disableCoupon",
    kind: "service",
    needs: "coupons.manage",
    run: (fx) => adminServices.disableCoupon(fx.coupons.disableService),
    unchanged: (fx) => couponState(fx.coupons.disableService),
  },
  {
    name: "deleteCoupon",
    kind: "service",
    needs: "coupons.manage",
    run: (fx) => adminServices.deleteCoupon(fx.coupons.removeService),
    unchanged: (fx) => couponState(fx.coupons.removeService),
  },
  { name: "listAdminCoupons", kind: "read", needs: "coupons.view", run: () => adminServices.listAdminCoupons(COUPON_LIST.parse({ q: couponCode("") })) },
  { name: "getAdminCoupon", kind: "read", needs: "coupons.view", run: (fx) => adminServices.getAdminCoupon(fx.coupons.sheet) },
];

const customerCases: GuardCase[] = [
  {
    name: "signOutCustomerEverywhereAction",
    kind: "action",
    needs: "customers.manage",
    run: (fx) => customerActions.signOutCustomerEverywhereAction(fx.customers.signOut),
    unchanged: (fx) => sessionCount(fx.customers.signOut),
  },
  {
    name: "signOutCustomerEverywhere",
    kind: "service",
    needs: "customers.manage",
    run: (fx) => adminServices.signOutCustomerEverywhere(fx.customers.signOutService),
    unchanged: (fx) => sessionCount(fx.customers.signOutService),
  },
  {
    name: "listAdminCustomers",
    kind: "read",
    needs: "customers.view",
    run: () => adminServices.listAdminCustomers(CUSTOMER_LIST.parse({ q: run })),
  },
  { name: "getAdminCustomer", kind: "read", needs: "customers.view", run: (fx) => adminServices.getAdminCustomer(fx.customers.sheet) },
  { name: "findStaffAccountHref", kind: "read", needs: "customers.view", run: (fx) => adminServices.findStaffAccountHref(fx.owner.id) },
];

const overviewCases: GuardCase[] = [
  { name: "getAdminNavCounts", kind: "read", needs: "staff", run: () => adminServices.getAdminNavCounts() },
  { name: "getDashboardSales", kind: "read", needs: "reports.view", run: () => adminServices.getDashboardSales(7) },
  { name: "getDailyRevenue", kind: "read", needs: "reports.view", run: () => adminServices.getDailyRevenue(7) },
  { name: "getBestSellers", kind: "read", needs: "reports.view", run: () => adminServices.getBestSellers(7) },
  { name: "getRecentOrders", kind: "read", needs: "orders.view", run: () => adminServices.getRecentOrders(1) },
  { name: "getDashboardWorkWaiting", kind: "read", needs: "staff", run: () => adminServices.getDashboardWorkWaiting() },
  { name: "getAccessContacts", kind: "read", needs: "staff", run: () => accessContacts.getAccessContacts() },
  { name: "getYourAccess", kind: "read", needs: "staff", run: () => accessContacts.getYourAccess() },
];

const userCases: GuardCase[] = [
  {
    name: "createUserAction",
    kind: "action",
    needs: "users.create",
    run: () => userActions.createUserAction(IDLE_FORM_STATE, newAccountForm("new-action")),
    unchanged: () => accountCount("new-action"),
  },
  {
    name: "createUser",
    kind: "service",
    needs: "users.create",
    run: () =>
      usersWrite.createUser({
        firstName: "New",
        lastName: `new-service-${run}`,
        email: `new-service@${domain}`,
        roleId: null,
        passwordMode: "generate",
        password: null,
        currentPassword: "",
      }),
    unchanged: () => accountCount("new-service"),
  },
  {
    name: "changeUserRoleAction",
    kind: "action",
    needs: "users.assign_role",
    run: (fx) =>
      userActions.changeUserRoleAction(
        IDLE_FORM_STATE,
        formOf({ userId: fx.accounts.role.id, roleId: "", expectedRoleId: fx.roles.usersView, currentPassword: "" }),
      ),
    unchanged: (fx) => accountState(fx.accounts.role.id),
  },
  {
    name: "changeUserRole",
    kind: "service",
    needs: "users.assign_role",
    run: (fx) =>
      usersWrite.changeUserRole({ userId: fx.accounts.roleService.id, roleId: null, expectedRoleId: fx.roles.usersView, currentPassword: "" }),
    unchanged: (fx) => accountState(fx.accounts.roleService.id),
  },
  {
    name: "disableUserAction",
    kind: "action",
    needs: "users.disable",
    run: (fx) => userActions.disableUserAction(fx.accounts.disable.id),
    unchanged: (fx) => accountState(fx.accounts.disable.id),
  },
  {
    name: "enableUserAction",
    kind: "action",
    needs: "users.disable",
    run: (fx) => userActions.enableUserAction(fx.accounts.enable.id),
    unchanged: (fx) => accountState(fx.accounts.enable.id),
  },
  {
    name: "setUserDisabled",
    kind: "service",
    needs: "users.disable",
    run: (fx) => usersWrite.setUserDisabled({ userId: fx.accounts.disableService.id, currentPassword: "" }, true),
    unchanged: (fx) => accountState(fx.accounts.disableService.id),
  },
  {
    name: "resetUserPasswordAction",
    kind: "action",
    needs: "users.reset_password",
    run: (fx) =>
      userActions.resetUserPasswordAction(
        IDLE_FORM_STATE,
        formOf({ userId: fx.accounts.reset.id, passwordMode: "generate", password: "", passwordConfirm: "", currentPassword: "" }),
      ),
    unchanged: (fx) => accountState(fx.accounts.reset.id),
  },
  {
    name: "resetUserPassword",
    kind: "service",
    needs: "users.reset_password",
    run: (fx) =>
      usersWrite.resetUserPassword({ userId: fx.accounts.resetService.id, passwordMode: "generate", password: null, currentPassword: "" }),
    unchanged: (fx) => accountState(fx.accounts.resetService.id),
  },
  {
    name: "signOutUserEverywhereAction",
    kind: "action",
    needs: "users.sign_out",
    run: (fx) => userActions.signOutUserEverywhereAction(fx.accounts.signOut.id),
    unchanged: (fx) => sessionCount(fx.accounts.signOut.id),
  },
  {
    name: "signOutUserEverywhere",
    kind: "service",
    needs: "users.sign_out",
    run: (fx) => usersWrite.signOutUserEverywhere(fx.accounts.signOutService.id),
    unchanged: (fx) => sessionCount(fx.accounts.signOutService.id),
  },
  {
    name: "deleteUserAction",
    kind: "action",
    needs: "users.delete",
    run: (fx) => userActions.deleteUserAction(fx.accounts.remove.id, { confirmation: fx.accounts.remove.email }),
    unchanged: (fx) => accountState(fx.accounts.remove.id),
  },
  {
    name: "deleteUser",
    kind: "service",
    needs: "users.delete",
    run: (fx) =>
      usersWrite.deleteUser({ userId: fx.accounts.removeService.id, confirmEmail: fx.accounts.removeService.email, currentPassword: "" }),
    unchanged: (fx) => accountState(fx.accounts.removeService.id),
  },
  {
    name: "searchRoleCandidatesAction",
    kind: "action",
    needs: "users.assign_role",
    run: (fx) => userActions.searchRoleCandidatesAction(fx.roles.usersView, IDLE_FORM_STATE, formOf({ q: `matrix ${run}` })),
  },
  { name: "listAdminUsers", kind: "read", needs: "users.view", run: () => usersRead.listAdminUsers(USER_LIST.parse({ q: run })) },
  { name: "listUserRoleFilterOptions", kind: "read", needs: "users.view", run: () => usersRead.listUserRoleFilterOptions() },
  { name: "getUserFigures", kind: "read", needs: "users.view", run: () => usersRead.getUserFigures() },
  { name: "getAdminUser", kind: "read", needs: "users.view", run: (fx) => usersRead.getAdminUser(fx.accounts.sheet.id) },
  { name: "isStaffAccount", kind: "read", needs: "users.view", run: (fx) => usersRead.isStaffAccount(fx.accounts.sheet.id) },
  { name: "getUserFormOptions", kind: "read", needs: "users.create", run: () => usersRead.getUserFormOptions() },
  { name: "getRoleMembers", kind: "widget", needs: "roles.view", run: (fx) => usersRead.getRoleMembers(fx.roles.sheet) },
];

const roleCases: GuardCase[] = [
  {
    name: "createRoleAction",
    kind: "action",
    needs: "roles.manage",
    run: () => roleActions.createRoleAction(IDLE_FORM_STATE, roleForm({ name: named("new"), permissions: ["roles.view"] })),
    // A valid form would end in the redirect to the new role: an invalid one answers.
    allowed: () => roleActions.createRoleAction(IDLE_FORM_STATE, roleForm({ name: "", permissions: ["roles.view"] })),
    unchanged: () => roleCount("new"),
  },
  {
    name: "createStaffRole",
    kind: "service",
    needs: "roles.manage",
    run: () => rolesWrite.createStaffRole(roleInput({ name: named("new service"), permissions: ["roles.view"] })),
    unchanged: () => roleCount("new service"),
  },
  {
    name: "updateRoleAction",
    kind: "action",
    needs: "roles.manage",
    run: (fx) =>
      roleActions.updateRoleAction(
        fx.roles.update,
        IDLE_FORM_STATE,
        roleForm({ name: named("update"), description: "Changed by the matrix.", permissions: ["roles.view"], version: 1 }),
      ),
    unchanged: (fx) => roleState(fx.roles.update),
  },
  {
    name: "updateStaffRole",
    kind: "service",
    needs: "roles.manage",
    run: (fx) =>
      rolesWrite.updateStaffRole(
        fx.roles.updateService,
        roleInput({ name: named("updateService"), description: "Changed by the matrix.", permissions: ["roles.view"], version: 1 }),
      ),
    unchanged: (fx) => roleState(fx.roles.updateService),
  },
  {
    name: "deleteRoleAction",
    kind: "action",
    needs: "roles.manage",
    run: (fx) => roleActions.deleteRoleAction(fx.roles.remove, 1),
    unchanged: (fx) => roleState(fx.roles.remove),
  },
  {
    name: "deleteStaffRole",
    kind: "service",
    needs: "roles.manage",
    run: (fx) => rolesWrite.deleteStaffRole({ roleId: fx.roles.removeService, version: 1 }),
    unchanged: (fx) => roleState(fx.roles.removeService),
  },
  { name: "listStaffRoles", kind: "read", needs: "roles.view", run: () => rolesRead.listStaffRoles() },
  { name: "getRoleComparison", kind: "read", needs: "roles.view", run: () => rolesRead.getRoleComparison() },
  { name: "getStaffRole", kind: "read", needs: "roles.view", run: (fx) => rolesRead.getStaffRole(fx.roles.sheet) },
  { name: "getRoleDraft", kind: "read", needs: "roles.manage", run: () => rolesRead.getRoleDraft(SUPPORT_ROLE_ID) },
  { name: "listAccessEvents", kind: "read", needs: "audit.view", run: () => auditRead.listAccessEvents(AUDIT_LIST.parse({})) },
];

const CASES: readonly GuardCase[] = [
  ...appearanceCases,
  ...seasonCases,
  ...engagementCases,
  ...orderCases,
  ...catalogCases,
  ...couponCases,
  ...customerCases,
  ...overviewCases,
  ...userCases,
  ...roleCases,
];

type GuardedCase = GuardCase & { needs: AccessRequirement };
const GUARDED = CASES.filter((c): c is GuardedCase => c.needs !== "none");

/** The export a case tries: "changeOrderAction:refund" tries changeOrderAction. */
const exportOf = (c: GuardCase) => c.name.split(":")[0] ?? c.name;

/**
 * Exports with no guard of their own, and why that is right: constants, and helpers that compute
 * from what they are given and read nothing.
 */
const PURE_EXPORTS: ReadonlySet<string> = new Set([
  // Constants.
  "ACCESS_CONTACT_LIMIT",
  "ACCESS_EVENT_SELECT",
  "APPEARANCE_REVISION_LIMIT",
  "BEST_SELLER_LIMIT",
  "COUPON_NOT_FOUND_MESSAGE",
  "CUSTOMER_SHEET_LIMITS",
  "NEWSLETTER_RECENT_DAYS",
  "ORDER_STATUSES_TO_FULFIL",
  "ORDER_STEP_REQUIREMENT",
  "OWNER_ROLE_FIXED_NOTE",
  "RECENT_ORDER_LIMIT",
  "ROLE_UNCHANGED_MESSAGE",
  "SALE_STATUSES",
  "SAVE_PRODUCT_REQUIREMENT",
  "SIGN_OUT_SELF_MESSAGE",
  "SPEND_STATUSES",
  // Pure helpers.
  "categoryHoldMessage",
  "dashboardWindows",
  "formatSubscribersCsv",
  "rankAccessContacts",
  "sheetStockLevel",
  "toCsvField",
]);

/**
 * Helpers that read for a caller that has already checked, and are tried through that caller's case:
 * the members search answers the search action after its authorize("users.assign_role"); the audit
 * rows become DTOs for listAccessEvents (audit.view) and getAdminUser's recent changes (users.view).
 */
const GUARDED_BY_CALLER: Readonly<Record<string, string>> = {
  searchRoleCandidates: "searchRoleCandidatesAction",
  toAccessEventDTOs: "listAccessEvents",
};

const ACTION_MODULES: Readonly<Record<string, Record<string, unknown>>> = {
  "appearance.ts": appearanceActions,
  "catalog.ts": catalogActions,
  "coupons.ts": couponActions,
  "customers.ts": customerActions,
  "engagement.ts": engagementActions,
  "orders.ts": orderActions,
  "roles.ts": roleActions,
  "seasons.ts": seasonActions,
  "users.ts": userActions,
};

/** The services a page or an action may call: the barrel, and the access services imported by path. */
const SERVICE_MODULES: Readonly<Record<string, Record<string, unknown>>> = {
  "src/server/admin": adminServices,
  "access/users-read": usersRead,
  "access/users-write": usersWrite,
  "access/roles-read": rolesRead,
  "access/roles-write": rolesWrite,
  "access/audit-read": auditRead,
  "access/contacts": accessContacts,
};

/** The area modules behind the barrel: everything they export goes through it. */
const AREA_MODULES: Readonly<Record<string, Record<string, unknown>>> = {
  appearance: appearanceModule,
  catalog: catalogModule,
  coupons: couponsModule,
  customers: customersModule,
  dashboard: dashboardModule,
  messages: messagesModule,
  "nav-counts": navCountsModule,
  newsletter: newsletterModule,
  orders: ordersModule,
  reviews: reviewsModule,
  seasons: seasonsModule,
};

// ───────────────────────────── Fixtures ─────────────────────────────

/** Staff accounts, one per key set and options, shared by every case that needs that set. */
const staffAccounts = new Map<string, Promise<StaffFixture>>();

function staffWith(keys: readonly Permission[], options: StaffOptions = {}): Promise<StaffFixture> {
  const key = JSON.stringify([closePermissions(keys), options.disabled ?? false, options.mustChangePassword ?? false]);
  let account = staffAccounts.get(key);
  if (!account) {
    account = createStaff(keys, options);
    staffAccounts.set(key, account);
  }
  return account;
}

async function makeAccount(label: string, options: { roleId?: string; disabled?: boolean } = {}) {
  const isDisabled = options.disabled ?? false;
  return db.user.create({
    data: {
      email: `${label}@${domain}`,
      passwordHash: "not-a-real-hash",
      firstName: "Matrix",
      lastName: `${label}-${run}`,
      role: legacyRoleFor({ isOwner: false, isDisabled }),
      disabledAt: isDisabled ? new Date() : null,
      staffMembership: options.roleId ? { create: { roleId: options.roleId } } : undefined,
    },
    select: { id: true, email: true },
  });
}

async function makeRole(label: string, keys: readonly Permission[]): Promise<string> {
  const name = named(label);
  const role = await db.staffRole.create({
    data: { name, nameKey: roleNameKey(name), description: "Made by the permission matrix.", permissions: closePermissions(keys) },
    select: { id: true },
  });
  return role.id;
}

async function makeProduct(
  commerce: CommerceFixture,
  { brandId, categoryId }: MatrixFixtures["catalog"],
  label: string,
): Promise<ProductRef> {
  const slug = `itest-${commerce.run}-matrix-product-${label}`;
  const product = await db.product.create({
    data: {
      slug,
      name: named(`Product ${label}`),
      tagline: "Tried by the permission matrix",
      description: "Created by the permission matrix.",
      status: ProductStatus.ACTIVE,
      brandId,
      categoryId,
      basePrice: 20_000,
      materials: "Aluminium",
      dimensions: "100 × 100 × 100 mm",
      specs: [],
      highlights: [],
      faqs: [],
      publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      variants: {
        create: [
          {
            sku: `MX${RUN}-${label}`.toUpperCase(),
            name: "graphite",
            colorName: "graphite",
            colorKey: "graphite",
            colorHex: "#333333",
            position: 0,
            isDefault: true,
            inventory: { create: { quantity: 20 } },
          },
        ],
      },
    },
    select: { id: true, variants: { select: { id: true } } },
  });
  return { id: product.id, slug, variantIds: product.variants.map((variant) => variant.id) };
}

/** A demo-paid guest order of one unit, placed through checkout, then taken through `before` by the Owner. */
async function placeOrderAt(commerce: CommerceFixture, owner: StaffFixture, label: string, row?: IntentRow): Promise<OrderRef> {
  const jar = new CookieJar();
  const variantId = commerce.products.plenty.variantIds[0] ?? "";
  await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));
  const email = commerce.email(`matrix-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`);
  const placed = await runInRequest(jar, () => placeOrder(null, checkoutInput(commerce, { email })));
  if (!placed.ok) throw new Error(placed.error.message);
  const order = await db.order.findUniqueOrThrow({ where: { number: placed.data.outcome.orderNumber }, select: { id: true, number: true } });
  if (row?.unpaid) {
    await db.payment.updateMany({ where: { orderId: order.id }, data: { status: PaymentStatus.PENDING } });
    await db.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.PENDING, paymentStatus: PaymentStatus.PENDING, paidAt: null },
    });
  }
  for (const intent of row?.before ?? []) {
    const result = await asAccount(owner, async () =>
      adminServices.changeAdminOrder(orderActionSchema.parse(await stepInput(order.id, intent))),
    );
    if (!result.ok) throw new Error(`${label}: ${intent} was refused: ${result.error.message}`);
  }
  return order;
}

async function buildFixtures(): Promise<MatrixFixtures> {
  const commerce = await createCommerceFixture();
  const owner = await createStaff(OWNER_ROLE_ID);
  const catalog = await db.product.findUniqueOrThrow({
    where: { id: commerce.products.plenty.id },
    select: { brandId: true, categoryId: true },
  });
  const customer = await makeAccount("customer");

  const orders = {} as Record<OrderKey, OrderRef>;
  for (const key of ORDER_KEYS) {
    const row: IntentRow | undefined =
      key === "ship" ? { label: key, intent: "ship", needs: "orders.fulfil", before: TO_DELIVERED.slice(0, 2) } : undefined;
    orders[key] = await placeOrderAt(commerce, owner, key, row);
  }
  for (const row of INTENT_ROWS) orders[`intent:${row.label}`] = await placeOrderAt(commerce, owner, `intent ${row.label}`, row);

  const products = {} as Record<ProductKey, ProductRef>;
  for (const key of PRODUCT_KEYS) products[key] = await makeProduct(commerce, catalog, key.replace(":", "-"));
  // A group's status move needs a draft to publish or an active product to take back: start from draft.
  await db.product.update({ where: { id: products["group:status"].id }, data: { status: ProductStatus.DRAFT } });

  const doomed = async (label: string) =>
    (
      await db.productCategory.create({
        data: {
          slug: `itest-${commerce.run}-matrix-${label}`,
          name: named(label),
          description: "Created by the permission matrix.",
          position: 95,
        },
        select: { id: true },
      })
    ).id;
  const categories = { doomed: await doomed("doomed"), doomedService: await doomed("doomed-service") };

  const coupons = {} as MatrixFixtures["coupons"];
  for (const key of COUPON_KEYS) {
    const coupon = await db.coupon.create({
      data: { code: couponCode(`G${key.toUpperCase()}`), type: DiscountType.PERCENTAGE, value: 10 },
      select: { id: true },
    });
    coupons[key] = coupon.id;
  }

  const review = async (label: string) =>
    (
      await db.review.create({
        data: {
          productId: commerce.products.backorder.id,
          rating: 4,
          status: ReviewStatus.PENDING,
          authorName: "Matrix",
          title: named(label),
          body: "Written by the permission matrix.",
        },
        select: { id: true },
      })
    ).id;
  const reviews = { action: await review("review action"), service: await review("review service") };

  const messages = {} as MatrixFixtures["messages"];
  for (const key of MESSAGE_KEYS) {
    const message = await db.contactMessage.create({
      data: {
        name: `Matrix ${key}`,
        email: commerce.email(`matrix-message-${key.toLowerCase()}`),
        topic: "other",
        status: ContactStatus.NEW,
        message: `Written by the permission matrix, ref ${run}.`,
      },
      select: { id: true },
    });
    messages[key] = message.id;
  }

  const subscriber = async (label: string) =>
    (await db.newsletterSubscriber.create({ data: { email: commerce.email(`matrix-${label}`), source: "footer" }, select: { id: true } })).id;
  const subscribers = { action: await subscriber("subscriber-action"), service: await subscriber("subscriber-service") };

  const customers = {} as MatrixFixtures["customers"];
  for (const key of CUSTOMER_KEYS) {
    const account = await makeAccount(`customer-${key.toLowerCase()}`);
    await startSession(account.id);
    customers[key] = account.id;
  }

  const roles = {
    usersView: await makeRole("users view", ["users.view"]),
  } as MatrixFixtures["roles"];
  for (const key of ROLE_KEYS) roles[key] = await makeRole(key, ["roles.view"]);

  const accounts = {} as MatrixFixtures["accounts"];
  for (const key of ACCOUNT_KEYS) {
    const label = `account-${key.toLowerCase()}`;
    const options = key === "role" || key === "roleService" ? { roleId: roles.usersView } : key === "enable" ? { disabled: true } : {};
    accounts[key] = await makeAccount(label, options);
    if (key === "signOut" || key === "signOutService") await startSession(accounts[key].id);
  }

  const revision = await db.appearanceRevision.create({
    data: { value: DEFAULT_APPEARANCE as unknown as Prisma.InputJsonObject, note: named("revision"), authorName: "Matrix" },
    select: { id: true },
  });
  const storedSeasons = await db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY }, select: { value: true } });
  const seasons = (storedSeasons && parseSeasonSettings(storedSeasons.value)) ?? DEFAULT_SEASONS;

  return {
    commerce,
    owner,
    catalog,
    customer,
    orders,
    products,
    categories,
    coupons,
    reviews,
    messages,
    subscribers,
    customers,
    accounts,
    roles,
    revisionId: revision.id,
    seasons,
  };
}

// ───────────────────────────── Expectations ─────────────────────────────

/** FORBIDDEN, or a form's refusal state (which carries only the refusal's words). */
function isRefusal(result: unknown): boolean {
  if (typeof result !== "object" || result === null) return false;
  if ("ok" in result) {
    const answer = result as ActionResult<unknown>;
    return !answer.ok && answer.error.code === "FORBIDDEN";
  }
  const { status, message = "" } = result as FormState<unknown>;
  return status === "error" && (message === CHANGE_PASSWORD_FIRST_MESSAGE || message.startsWith("Your role, "));
}

/** An action's or a form's success. */
function expectSuccess(result: unknown): void {
  if (typeof result === "object" && result !== null && "ok" in result) expect(result).toMatchObject({ ok: true });
  else expect(result, JSON.stringify(result)).toMatchObject({ status: "success" });
}

function expectPasswordFirst(result: unknown): void {
  if (typeof result === "object" && result !== null && "ok" in result) {
    expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN", message: CHANGE_PASSWORD_FIRST_MESSAGE } });
    return;
  }
  expect(result).toMatchObject({ status: "error", message: CHANGE_PASSWORD_FIRST_MESSAGE });
}

async function expectStatus(attempt: Promise<unknown>, status: number): Promise<void> {
  expect(((await attempt) as Response).status).toBe(status);
}

/** Signed out, or a disabled account's browser: sent to sign in (a route: its bare 404; a widget: null). */
async function expectSignedOut(c: GuardCase, attempt: Promise<unknown>): Promise<void> {
  if (c.kind === "route") await expectStatus(attempt, 404);
  else if (c.kind === "widget") expect(await attempt).toBeNull();
  else await expect(attempt).rejects.toMatchObject({ digest: expect.stringMatching(SIGN_IN_REDIRECT) });
}

// ───────────────────────────── The matrix ─────────────────────────────

describe.skipIf(!hasSeededDatabase)("the permission matrix", () => {
  let fx: MatrixFixtures;
  let disabledWithEverything: StaffFixture;
  let passwordDue: StaffFixture;
  let seasonsBefore: { value: Prisma.JsonValue; updatedBy: string | null; updatedById: string | null } | null = null;

  beforeAll(async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    seasonsBefore = await db.storeSetting.findUnique({
      where: { key: SEASONS_SETTING_KEY },
      select: { value: true, updatedBy: true, updatedById: true },
    });
    fx = await buildFixtures();
    disabledWithEverything = await staffWith(ALL_PERMISSIONS, { disabled: true });
    passwordDue = await staffWith(ALL_PERMISSIONS, { mustChangePassword: true });
  }, 120_000);

  afterAll(async () => {
    if (!fx) return;
    const staff = await Promise.all(staffAccounts.values());
    const mine = await db.user.findMany({ where: { email: { endsWith: `@${domain}` } }, select: { id: true } });
    const userIds = [...staff, ...mine, fx.owner].map((account) => account.id);
    await db.appearanceDraft.deleteMany({ where: { userId: { in: userIds } } });
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
    await db.staffRole.deleteMany({ where: { name: { startsWith: `Matrix ${run} ` } } });
    await db.appearanceRevision.deleteMany({ where: { id: fx.revisionId } });
    if (seasonsBefore) {
      const { value, updatedBy, updatedById } = seasonsBefore;
      await db.storeSetting.update({
        where: { key: SEASONS_SETTING_KEY },
        data: { value: value as Prisma.InputJsonValue, updatedBy, updatedById },
      });
    } else {
      await db.storeSetting.deleteMany({ where: { key: SEASONS_SETTING_KEY } });
    }
    await db.coupon.deleteMany({ where: { code: { startsWith: couponCode("") } } });
    await db.review.deleteMany({ where: { title: { startsWith: `Matrix ${run} ` } } });
    await db.contactMessage.deleteMany({ where: { message: { endsWith: `ref ${run}.` } } });
    await db.newsletterSubscriber.deleteMany({ where: { email: { endsWith: `@itest-${fx.commerce.run}.example` } } });
    await db.productCategory.deleteMany({ where: { slug: { startsWith: `itest-${fx.commerce.run}-matrix-` } } });
    // Removes the orders (by email domain), the products made here with the fixture's, brand and category.
    await fx.commerce.destroy();
    vi.unstubAllEnvs();
  });

  /** One try as `account` (null: a visitor without a session), after the case's own preparation. */
  async function attempt(c: GuardCase, account: { id: string } | null, work = c.run): Promise<unknown> {
    await c.prepare?.(fx, account);
    return asAccount(account, () => work(fx));
  }

  /** The try leaves what the case would touch as it was. */
  async function expectUnchanged(c: GuardCase, refusedTry: () => Promise<void>): Promise<void> {
    const before = await c.unchanged?.(fx);
    await refusedTry();
    expect(await c.unchanged?.(fx)).toEqual(before);
  }

  describe.each(GUARDED)("$name", (c) => {
    let refused: StaffFixture | null = null;
    let allowed: StaffFixture;

    beforeAll(async () => {
      // Every staff role meets "staff": there is nobody to refuse.
      if (c.needs !== "staff") refused = await staffWith(everythingBut(c.needs));
      allowed = await staffWith(exactly(c.needs));
    });

    it("sends a signed-out visitor to sign in", async () => {
      await expectUnchanged(c, () => expectSignedOut(c, attempt(c, null)));
    });

    it("answers 404 to a customer", async () => {
      await expectUnchanged(c, async () => {
        const answer = attempt(c, fx.customer);
        if (c.kind === "route") await expectStatus(answer, 404);
        else if (c.kind === "widget") expect(await answer).toBeNull();
        else await expect(answer).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      });
    });

    if (c.needs !== "staff") {
      it("refuses staff with everything but what it needs", async () => {
        await expectUnchanged(c, async () => {
          resetCacheCalls();
          const answer = attempt(c, refused);
          if (c.kind === "read") await expect(answer).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
          else if (c.kind === "route") await expectStatus(answer, 404);
          else if (c.kind === "widget") expect(await answer).toBeNull();
          else if (c.lockedGroup) {
            // Past the action's door with another group's key: the save goes through and leaves this group alone.
            expectSuccess(await answer);
          } else {
            expectForbidden((await answer) as ActionResult<unknown> | FormState<unknown>);
            if (c.kind === "action") {
              // The page re-renders without the control the role lacks; nothing it would have expired is.
              expect(cacheCalls.some((call) => call.fn === "refresh")).toBe(true);
              expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
            }
          }
        });
      });
    }

    it("lets staff with exactly what it needs past the guard", async () => {
      const before = c.lockedGroup ? await c.unchanged?.(fx) : undefined;
      const answer = attempt(c, allowed, c.allowed ?? c.run);
      if (c.kind === "route") {
        await expectStatus(answer, c.allowedStatus ?? 200);
        return;
      }
      const result = await answer;
      if (c.kind === "read") return;
      if (c.kind === "widget") {
        expect(result).not.toBeNull();
        return;
      }
      expect(isRefusal(result), JSON.stringify(result)).toBe(false);
      if (c.succeeds || c.lockedGroup) expectSuccess(result);
      // A group's own key writes it.
      if (c.lockedGroup) expect(await c.unchanged?.(fx)).not.toEqual(before);
    });

    it("treats a disabled account with every key as signed out", async () => {
      await expectUnchanged(c, () => expectSignedOut(c, attempt(c, disabledWithEverything)));
    });

    it("refuses staff whose password change is due", async () => {
      await expectUnchanged(c, async () => {
        const answer = attempt(c, passwordDue);
        if (c.kind === "route") await expectStatus(answer, 404);
        else if (c.kind === "widget") expect(await answer).toBeNull();
        else if (c.kind === "read") await expect(answer).rejects.toMatchObject({ digest: expect.stringMatching(PASSWORD_REDIRECT) });
        else expectPasswordFirst(await answer);
      });
    });
  });

  describe("ending a preview", () => {
    it("needs no permission, and takes away only the caller's own draft", async () => {
      const value = DEFAULT_APPEARANCE as unknown as Prisma.InputJsonObject;
      await db.appearanceDraft.upsert({ where: { userId: fx.owner.id }, create: { userId: fx.owner.id, value }, update: { value } });
      await db.appearanceDraft.upsert({ where: { userId: fx.customer.id }, create: { userId: fx.customer.id, value }, update: { value } });

      // Signed out: nothing to take but the cookie.
      expect(await asAccount(null, () => appearanceActions.endAppearancePreviewAction())).toMatchObject({ ok: true });
      await asAccount(null, () => adminServices.endAppearancePreview());
      // A customer: their own draft only (one left behind by an account that lost its role, say).
      expect(await asAccount(fx.customer, () => appearanceActions.endAppearancePreviewAction())).toMatchObject({ ok: true });
      expect(await db.appearanceDraft.count({ where: { userId: fx.customer.id } })).toBe(0);
      expect(await db.appearanceDraft.count({ where: { userId: fx.owner.id } })).toBe(1);
    });
  });

  // ───────────────────────────── The lists ─────────────────────────────

  it("covers every exported admin action", () => {
    const modules = readdirSync(path.resolve("src/actions/admin"))
      .filter((file) => file.endsWith(".ts") && file !== "refused.ts")
      .sort();
    expect(modules).toEqual(Object.keys(ACTION_MODULES).sort());

    const exported = Object.values(ACTION_MODULES).flatMap((module) => Object.keys(module));
    const tried = new Set(CASES.filter((c) => c.kind === "action").map(exportOf));
    expect([...tried].sort()).toEqual([...new Set(exported)].sort());
  });

  it("tries every step of an order and every group of the product sheet", () => {
    const intents = new Set(INTENT_ROWS.map((row) => row.intent));
    expect([...intents].sort()).toEqual([...ORDER_ACTION_INTENTS].sort());
    const groups = CASES.filter((c) => c.lockedGroup).map((c) => c.name.split(":")[1]);
    expect(groups.sort()).toEqual([...PRODUCT_FIELD_GROUP_NAMES].sort());
    expect(new Set(CASES.map((c) => c.name)).size).toBe(CASES.length);
  });

  it("covers every exported read and write service", () => {
    const exported = new Set(Object.values(SERVICE_MODULES).flatMap((module) => Object.keys(module)));
    const tried = new Set(CASES.filter((c) => c.kind !== "action" && c.kind !== "route").map(exportOf));

    const untried = [...exported].filter((name) => !tried.has(name) && !PURE_EXPORTS.has(name) && !(name in GUARDED_BY_CALLER));
    expect(untried).toEqual([]);
    // No row or list entry for something that is no longer exported.
    expect([...tried, ...PURE_EXPORTS, ...Object.keys(GUARDED_BY_CALLER)].filter((name) => !exported.has(name))).toEqual([]);
    for (const [helper, caller] of Object.entries(GUARDED_BY_CALLER)) expect(CASES.map(exportOf), helper).toContain(caller);
    // Only its own module deletes a draft, and only the caller's (spec 2.7).
    expect(exported.has("deleteAppearanceDraft")).toBe(false);
  });

  it("serves every export of the area modules through the barrel", () => {
    const barrel = new Set(Object.keys(adminServices));
    const missing = Object.entries(AREA_MODULES).flatMap(([area, module]) =>
      Object.keys(module)
        .filter((name) => !barrel.has(name))
        .map((name) => `${area}: ${name}`),
    );
    expect(missing).toEqual([]);
  });
});
