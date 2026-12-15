/**
 * The admin catalogue's input: the product list's URL, the product sheet, a new product, a new
 * variant and a category. A plain module (not "use server"): the pages, the actions and the services
 * parse with the same schemas, and the pages pass the limits to the forms for their native
 * constraints, so the browser never loads the schemas.
 *
 * Money is typed in currency units ("349" or "349.50") and stored as integer cents. Field errors are
 * keyed by the names the forms show them under; a row of a list by its place in it ("variants.2.sku",
 * "specs.0.label"), counted the way the form lists the rows.
 */
import { z } from "zod";

import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import { ProductStatus } from "@/generated/prisma/enums";
import { parseMoneyInput } from "@/lib/money";
import { SHA256_HEX_LENGTH } from "@/lib/product-images";
import { PROCEDURAL_FAMILIES, type FamilyParams, type ProceduralFamily } from "@/lib/three/model-descriptor";
import { readFamilyParams } from "@/lib/three/model-params";
import { isValidSlug } from "@/lib/validation/listing";
import { isValidEntityId } from "@/lib/validation/review";

/** Stock as the list filters it: see AdminStockLevel in src/server/admin/catalog/types.ts. */
export const PRODUCT_STOCK_LEVELS = ["in", "low", "out"] as const;

/**
 * The product list. Newest change first by default, so a product just saved or created leads.
 * Price sorts by the cheapest variant, stock by the units that can be sold.
 */
export const PRODUCT_LIST = defineAdminList({
  path: routes.adminProducts(),
  sorts: { updated: "desc", name: "asc", price: "asc", stock: "asc" },
  defaultSort: "updated",
  filters: {
    status: z.enum(ProductStatus),
    category: z.string().refine(isValidSlug),
    brand: z.string().refine(isValidSlug),
    stock: z.enum(PRODUCT_STOCK_LEVELS),
  },
});
export type ProductListQuery = ReturnType<typeof PRODUCT_LIST.parse>;

export const CATALOG_LIMITS = {
  name: 80,
  slug: 80,
  tagline: 160,
  description: 6000,
  materials: 300,
  dimensions: 120,
  badge: 30,
  /** The tags box as a whole, and one tag in it. */
  tags: 400,
  tag: 40,
  maxTags: 20,
  highlight: 160,
  maxHighlights: 12,
  specGroup: 40,
  specLabel: 60,
  specValue: 240,
  maxSpecs: 40,
  faqQuestion: 200,
  faqAnswer: 1500,
  maxFaqs: 20,
  seoTitle: 70,
  seoDescription: 160,
  sku: 40,
  finish: 40,
  size: 40,
  maxStock: 99_999,
  maxWeightGrams: 200_000,
  /** Typed as currency units; one million at most. */
  maxPrice: 1_000_000,
  maxVariants: 60,
  maxCollections: 40,
  categoryName: 60,
  categoryDescription: 600,
  maxPosition: 999,
  imageUrl: 200,
  /** A rendered set: every view of the default colour, two of each other, and the social card. */
  maxPictures: 4 + 2 * 60 + 1,
  pictureSlot: 120,
} as const;
export type CatalogLimits = typeof CATALOG_LIMITS;

const CENTS_PER_UNIT = 100;
const MAX_PRICE_CENTS = CATALOG_LIMITS.maxPrice * CENTS_PER_UNIT;
const SKU_PATTERN = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const WHOLE_NUMBER_PATTERN = /^-?\d+$/;
const LINE_BREAK = /\r?\n/;
const TAG_SEPARATOR = ",";
const WHITESPACE_RUN = /\s+/g;
/** A site path to a picture under /public/images, as the seed writes them. */
const IMAGE_PATH_PATTERN = /^\/images\/[a-zA-Z0-9/_.-]+\.(?:jpe?g|png|webp|avif)$/;

const tooLong = (max: number) => `Keep it under ${max} characters`;

export const COMPARE_AT_MESSAGE = "Set it above the price it is sold at, or leave it empty";
export const DUPLICATE_SKU_MESSAGE = "Another variant already uses this SKU";
export const DUPLICATE_PRODUCT_SLUG_MESSAGE = "Another product already uses this slug";
export const DUPLICATE_CATEGORY_SLUG_MESSAGE = "Another category already uses this slug";

/** A record id from the form: the shape of a cuid, so junk never reaches a query. */
const idSchema = (message: string) => z.string().trim().refine(isValidEntityId, message);

/** An id the form may leave empty ("" is null): a new record, no parent. */
const optionalIdSchema = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || isValidEntityId(value), message)
    .transform((value) => (value ? value : null));

/** Colour keys are slugs of the colour name ("graphite"), the same everywhere in the catalogue. */
const colorKeySchema = z.string().trim().refine(isValidSlug, "Choose a colour");

const requiredText = (max: number, message: string) => z.string().trim().min(1, message).max(max, tooLong(max));

/** Text a draft may leave empty; publishing asks for it (see the sheet's checks). */
const draftText = (max: number) => z.string().trim().max(max, tooLong(max));

/** Browsers post a text area's line breaks as CRLF; the store splits paragraphs on LF, and limits count LF. */
const CRLF = /\r\n?/g;
const multiline = <TSchema extends z.ZodType<unknown, string>>(schema: TSchema) =>
  z
    .string()
    .transform((value) => value.replace(CRLF, "\n"))
    .pipe(schema);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, tooLong(max))
    .transform((value) => (value ? value : null));

export const SLUG_MESSAGE = "Use lowercase letters, numbers and single hyphens, such as sotto-one";

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter a slug")
  .max(CATALOG_LIMITS.slug, tooLong(CATALOG_LIMITS.slug))
  .refine(isValidSlug, SLUG_MESSAGE);

/** SKUs are stored uppercase ("SOT-ONE-GRA-LTH"), so input is uppercased first. */
const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, "Enter a SKU")
  .max(CATALOG_LIMITS.sku, tooLong(CATALOG_LIMITS.sku))
  .regex(SKU_PATTERN, "Use letters, numbers and single hyphens, such as SOT-ONE-GRA");

const MONEY_MESSAGE = "Enter an amount such as 349 or 349.50";
const PRICE_RANGE_MESSAGE = `Enter an amount above 0 and up to ${CATALOG_LIMITS.maxPrice.toLocaleString("en-US")}`;

/** "349.50" to 34950 cents; "" to null. */
const moneyText = z
  .string()
  .trim()
  .transform((value, context): number | null => {
    if (value === "") return null;
    const cents = parseMoneyInput(value);
    if (cents === null) {
      context.addIssue({ code: "custom", message: MONEY_MESSAGE });
      return z.NEVER;
    }
    return cents;
  })
  .refine((cents) => cents === null || (cents > 0 && cents <= MAX_PRICE_CENTS), PRICE_RANGE_MESSAGE);

const requiredMoney = (message: string) =>
  moneyText.transform((cents, context): number => {
    if (cents !== null) return cents;
    context.addIssue({ code: "custom", message });
    return z.NEVER;
  });

interface WholeNumberRange {
  min: number;
  max: number;
  /** Shown for anything else: a decimal, a word, a number out of range. */
  message: string;
}

function toWholeNumber(value: string, range: WholeNumberRange, context: z.core.$RefinementCtx): number {
  const number = WHOLE_NUMBER_PATTERN.test(value) ? Number(value) : Number.NaN;
  if (Number.isSafeInteger(number) && number >= range.min && number <= range.max) return number;
  context.addIssue({ code: "custom", message: range.message });
  return z.NEVER;
}

/** A whole number typed in a text box. */
const wholeNumber = (range: WholeNumberRange) =>
  z
    .string()
    .trim()
    .transform((value, context) => toWholeNumber(value, range, context));

/** The same, or null when the box is left empty. */
const optionalWholeNumber = (range: WholeNumberRange) =>
  z
    .string()
    .trim()
    .transform((value, context) => (value === "" ? null : toWholeNumber(value, range, context)));

const STOCK_MESSAGE = `Enter the units on the shelf, from 0 to ${CATALOG_LIMITS.maxStock.toLocaleString("en-US")}`;
const stockSchema = wholeNumber({ min: 0, max: CATALOG_LIMITS.maxStock, message: STOCK_MESSAGE });

/** On the sheet a count below zero (backorders owed) may stay as it is; nobody types one (see variantRowSchema). */
const sheetStockSchema = wholeNumber({ min: -CATALOG_LIMITS.maxStock, max: CATALOG_LIMITS.maxStock, message: STOCK_MESSAGE });

/** The stock the form was drawn with. Below zero means units owed to backorders. */
const stockWasSchema = wholeNumber({
  min: -CATALOG_LIMITS.maxStock,
  max: CATALOG_LIMITS.maxStock,
  message: "Reload the page and try again",
});

/** Comma-separated, stored lowercase and without repeats ("wireless,over-ear"). */
const tagsSchema = z
  .string()
  .max(CATALOG_LIMITS.tags, tooLong(CATALOG_LIMITS.tags))
  .transform((value) => [
    ...new Set(
      value
        .split(TAG_SEPARATOR)
        .map((tag) => tag.replace(WHITESPACE_RUN, " ").trim().toLowerCase())
        .filter((tag) => tag.length > 0),
    ),
  ])
  .refine((tags) => tags.length <= CATALOG_LIMITS.maxTags, `Use at most ${CATALOG_LIMITS.maxTags} tags`)
  .refine(
    (tags) => tags.every((tag) => tag.length <= CATALOG_LIMITS.tag),
    `Keep each tag under ${CATALOG_LIMITS.tag} characters`,
  );

/** One highlight per line; blank lines are dropped. */
const highlightsSchema = z
  .string()
  .transform((value) =>
    value
      .split(LINE_BREAK)
      .map((line) => line.replace(WHITESPACE_RUN, " ").trim())
      .filter((line) => line.length > 0),
  )
  .refine(
    (lines) => lines.length <= CATALOG_LIMITS.maxHighlights,
    `Keep it to ${CATALOG_LIMITS.maxHighlights} highlights`,
  )
  .refine(
    (lines) => lines.every((line) => line.length <= CATALOG_LIMITS.highlight),
    `Keep each highlight under ${CATALOG_LIMITS.highlight} characters`,
  );

const specRowSchema = z.object({
  group: requiredText(CATALOG_LIMITS.specGroup, "Name the group, such as Sound"),
  label: requiredText(CATALOG_LIMITS.specLabel, "Name the property, such as Driver"),
  value: requiredText(CATALOG_LIMITS.specValue, "Enter the value"),
});
export type SpecRowInput = z.infer<typeof specRowSchema>;

const faqRowSchema = z.object({
  question: requiredText(CATALOG_LIMITS.faqQuestion, "Write the question"),
  answer: multiline(requiredText(CATALOG_LIMITS.faqAnswer, "Write the answer")),
});
export type FaqRowInput = z.infer<typeof faqRowSchema>;

/** Rows of a list editor. A row left entirely blank is null (dropped); its place still names the others' errors. */
function rowList<TRow extends z.ZodType>(row: TRow, max: number, noun: string) {
  return z
    .array(row.nullable())
    .max(max, `Keep it to ${max} ${noun}`)
    .transform((rows) => rows.filter((entry): entry is NonNullable<typeof entry> => entry !== null));
}

/** A count below zero may stay as it was drawn (backorders owed), but nobody types a new one. */
function checkOwedStock(row: { stock?: unknown; stockWas?: unknown }, context: z.core.$RefinementCtx): void {
  if (typeof row.stock === "number" && row.stock < 0 && row.stock !== row.stockWas) {
    context.addIssue({ code: "custom", path: ["stock"], message: STOCK_MESSAGE });
  }
}

const variantIdSchema = idSchema("Reload the page and try again");

const variantRowSchema = z
  .object({
    id: variantIdSchema,
    sku: skuSchema,
    price: moneyText,
    compareAtPrice: moneyText,
    stock: sheetStockSchema,
    stockWas: stockWasSchema,
  })
  .superRefine(checkOwedStock);
export type VariantRowInput = z.infer<typeof variantRowSchema>;

const familySchema = z.enum(PROCEDURAL_FAMILIES, { error: "Choose the shape of its 3D model" });

/** A family's shape params as a form posts them: one text per field ("params.cupShape" → "oval"). */
const postedParamsSchema = z.record(z.string(), z.string());

function isProceduralFamily(value: unknown): value is ProceduralFamily {
  return typeof value === "string" && (PROCEDURAL_FAMILIES as readonly string[]).includes(value);
}

/** Puts a message under each param field the family does not accept ("params.cupShape"). */
function checkParams(value: { family?: unknown; params?: unknown }, context: z.core.$RefinementCtx): void {
  // Runs even when another field failed: only check what parsed.
  if (!isProceduralFamily(value.family) || typeof value.params !== "object" || value.params === null) return;
  const result = readFamilyParams(value.family, value.params as Record<string, string>);
  if (result.ok) return;
  for (const [name, message] of Object.entries(result.errors)) {
    context.addIssue({ code: "custom", path: ["params", name], message });
  }
}

/** The posted params as the family's typed params; only reached once checkParams found nothing. */
function typedParams(family: ProceduralFamily, posted: Record<string, string>): FamilyParams[ProceduralFamily] {
  const result = readFamilyParams(family, posted);
  if (!result.ok) throw new Error("Params were checked before they were read");
  return result.params;
}

/** The 3D model a form chose: its family and that family's shape params. */
export interface ModelChoice {
  family: ProceduralFamily;
  params: FamilyParams[ProceduralFamily];
}

const PUBLISH_REQUIREMENTS = [
  ["tagline", "Write a tagline before publishing"],
  ["description", "Write the description before publishing"],
  ["materials", "List the materials before publishing"],
  ["dimensions", "Enter the dimensions before publishing"],
] as const;

type PublishCopy = Partial<Record<(typeof PUBLISH_REQUIREMENTS)[number][0], unknown>>;

/**
 * The copy an active product must have, under each empty field. The sheet checks it against the
 * status it posts; the save checks it again against the status it keeps, which is the stored one when
 * the actor may not change the status (src/domain/access/product-groups.ts).
 */
export function publishRequirementErrors(copy: PublishCopy): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const [field, message] of PUBLISH_REQUIREMENTS) {
    if (copy[field] === "") fieldErrors[field] = [message];
  }
  return fieldErrors;
}

/** The product sheet. Ids are checked against the database by the service. */
export const productSheetSchema = z
  .object({
    name: requiredText(CATALOG_LIMITS.name, "Enter the product name"),
    slug: slugSchema,
    tagline: draftText(CATALOG_LIMITS.tagline),
    description: multiline(draftText(CATALOG_LIMITS.description)),
    materials: draftText(CATALOG_LIMITS.materials),
    dimensions: draftText(CATALOG_LIMITS.dimensions),
    weightGrams: optionalWholeNumber({
      min: 1,
      max: CATALOG_LIMITS.maxWeightGrams,
      message: `Enter the weight in whole grams, up to ${CATALOG_LIMITS.maxWeightGrams.toLocaleString("en-US")}`,
    }),
    brandId: idSchema("Choose a brand"),
    categoryId: idSchema("Choose a category"),
    status: z.enum(ProductStatus, { error: "Choose draft or active" }),
    isFeatured: z.boolean(),
    badge: optionalText(CATALOG_LIMITS.badge),
    basePrice: requiredMoney("Enter the price"),
    compareAtPrice: moneyText,
    tags: tagsSchema,
    highlights: highlightsSchema,
    specs: rowList(specRowSchema, CATALOG_LIMITS.maxSpecs, "specifications"),
    faqs: rowList(faqRowSchema, CATALOG_LIMITS.maxFaqs, "questions"),
    collectionIds: z.array(idSchema("Choose a collection")).max(CATALOG_LIMITS.maxCollections),
    /** Empty only while the product has no variant. */
    defaultVariantId: optionalIdSchema("Choose the default variant"),
    variants: z.array(variantRowSchema).max(CATALOG_LIMITS.maxVariants),
    seoTitle: optionalText(CATALOG_LIMITS.seoTitle),
    seoDescription: optionalText(CATALOG_LIMITS.seoDescription),
    /** Absent for a product drawn from a model file, which the sheet does not edit. */
    family: familySchema.optional(),
    params: postedParamsSchema,
  })
  .superRefine((sheet, context) => {
    // Every check runs even when a field above failed, so all problems show at once: guard the types.
    checkParams(sheet, context);
    if (sheet.status === ProductStatus.ACTIVE) {
      for (const [field, [message = ""]] of Object.entries(publishRequirementErrors(sheet))) {
        context.addIssue({ code: "custom", path: [field], message });
      }
    }
    const basePrice = typeof sheet.basePrice === "number" ? sheet.basePrice : null;
    if (basePrice !== null && typeof sheet.compareAtPrice === "number" && sheet.compareAtPrice <= basePrice) {
      context.addIssue({ code: "custom", path: ["compareAtPrice"], message: COMPARE_AT_MESSAGE });
    }
    if (!Array.isArray(sheet.variants)) return;
    const seenSkus = new Set<string>();
    sheet.variants.forEach((variant, index) => {
      const price = typeof variant.price === "number" ? variant.price : basePrice;
      if (price !== null && typeof variant.compareAtPrice === "number" && variant.compareAtPrice <= price) {
        context.addIssue({ code: "custom", path: ["variants", index, "compareAtPrice"], message: COMPARE_AT_MESSAGE });
      }
      if (typeof variant.sku !== "string") return;
      if (seenSkus.has(variant.sku)) {
        context.addIssue({ code: "custom", path: ["variants", index, "sku"], message: DUPLICATE_SKU_MESSAGE });
      }
      seenSkus.add(variant.sku);
    });
  })
  .transform(({ family, params, ...sheet }) => ({
    ...sheet,
    model: family ? ({ family, params: typedParams(family, params) } satisfies ModelChoice) : null,
  }));
export type ProductSheetInput = z.infer<typeof productSheetSchema>;

/**
 * The stock form of a role that may count stock and change nothing else on the sheet: each variant's
 * units on the shelf, with the count the form was drawn with (see writeStock in
 * src/server/admin/catalog/stock.ts). Posted like the sheet's variant rows ("variants.stock").
 */
export const productStockSchema = z.object({
  variants: z
    .array(z.object({ id: variantIdSchema, stock: sheetStockSchema, stockWas: stockWasSchema }).superRefine(checkOwedStock))
    .min(1, "Reload the page and try again")
    .max(CATALOG_LIMITS.maxVariants),
});
export type ProductStockInput = z.infer<typeof productStockSchema>;

/** A new product: what it needs to exist as a draft with one variant and a 3D model. */
export const productCreateSchema = z
  .object({
    name: requiredText(CATALOG_LIMITS.name, "Enter the product name"),
    slug: slugSchema,
    brandId: idSchema("Choose a brand"),
    categoryId: idSchema("Choose a category"),
    family: familySchema,
    params: postedParamsSchema,
    basePrice: requiredMoney("Enter the price"),
    colorKey: colorKeySchema,
    sku: skuSchema,
    stock: stockSchema,
  })
  .superRefine(checkParams)
  .transform(({ family, params, ...input }) => ({
    ...input,
    model: { family, params: typedParams(family, params) } satisfies ModelChoice,
  }));
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

/** A variant added to an existing product. Its colour comes from the catalogue's colours. */
export const variantCreateSchema = z.object({
  colorKey: colorKeySchema,
  finish: optionalText(CATALOG_LIMITS.finish),
  size: optionalText(CATALOG_LIMITS.size),
  sku: skuSchema,
  price: moneyText,
  stock: stockSchema,
});
export type VariantCreateInput = z.infer<typeof variantCreateSchema>;

/** A category, new (no id) or changed. */
export const categorySchema = z.object({
  categoryId: optionalIdSchema("Reload the page and try again"),
  name: requiredText(CATALOG_LIMITS.categoryName, "Enter the category name"),
  slug: slugSchema,
  description: multiline(requiredText(CATALOG_LIMITS.categoryDescription, "Write a sentence or two for its page")),
  position: wholeNumber({
    min: 0,
    max: CATALOG_LIMITS.maxPosition,
    message: `Enter a whole number from 0 to ${CATALOG_LIMITS.maxPosition}`,
  }),
  parentId: optionalIdSchema("Choose a parent from the list"),
  imageUrl: optionalText(CATALOG_LIMITS.imageUrl).refine(
    (value) => value === null || IMAGE_PATH_PATTERN.test(value),
    "Enter a path under /images, such as /images/editorial/category-headphones.jpg",
  ),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const recordIdSchema = idSchema("Reload the page and try again");

const sha256Schema = z
  .string()
  .regex(new RegExp(`^[0-9a-f]{${SHA256_HEX_LENGTH}}$`), "Render the pictures again");
/** A slot id: a colour key and a view ("graphite-hero"), or "social". */
const pictureSlotSchema = z.string().max(CATALOG_LIMITS.pictureSlot).refine(isValidSlug, "Render the pictures again");

/**
 * A rendered set of pictures to save: the fingerprint of the product it was drawn from and, per
 * slot, the hash of the uploaded file. The service checks both against the product as it is.
 */
export const picturesSaveSchema = z.object({
  fingerprint: sha256Schema,
  pictures: z
    .array(z.object({ slot: pictureSlotSchema, sha256: sha256Schema }))
    .min(1, "Render the pictures again")
    .max(CATALOG_LIMITS.maxPictures),
});
export type PicturesSaveInput = z.infer<typeof picturesSaveSchema>;
