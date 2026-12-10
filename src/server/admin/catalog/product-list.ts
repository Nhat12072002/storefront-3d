import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult } from "@/components/admin/kit/list-query";
import { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { productImagePath } from "@/lib/product-images";
import type { ProductListQuery } from "@/lib/validation/admin/catalog";

import type { AdminOption, AdminProductRow, AdminStockLevel } from "./types";

/*
 * The product list sorts and filters on figures summed over the variants (the cheapest price, the
 * units that can be sold, how many variants run low), which Prisma's query builder cannot order or
 * filter by. One SQL statement therefore picks the page of ids, so sorting, filtering and paging all
 * happen in the database; a second, ordinary Prisma read fetches what those rows print. The SQL keeps
 * to what SQLite and PostgreSQL share (quoted identifiers, CASE, COALESCE, LIKE … ESCAPE), so the
 * database switch the schema plans for does not touch it.
 */

const AVAILABLE_UNITS = Prisma.sql`(CASE WHEN COALESCE(i."quantity", 0) - COALESCE(i."reserved", 0) > 0
  THEN COALESCE(i."quantity", 0) - COALESCE(i."reserved", 0) ELSE 0 END)`;
const STOCK = Prisma.sql`COALESCE(SUM(${AVAILABLE_UNITS}), 0)`;
/** Variants at or under their threshold, the sold-out ones included; a variant never stocked counts. */
const LOW_VARIANTS = Prisma.sql`COALESCE(SUM(CASE WHEN v."id" IS NOT NULL
  AND ${AVAILABLE_UNITS} <= COALESCE(i."lowStockThreshold", 0) THEN 1 ELSE 0 END), 0)`;
const MIN_PRICE = Prisma.sql`MIN(COALESCE(v."price", p."basePrice"))`;
const MAX_PRICE = Prisma.sql`MAX(COALESCE(v."price", p."basePrice"))`;

const FROM_PRODUCTS = Prisma.sql`FROM "Product" p
  JOIN "ProductCategory" c ON c."id" = p."categoryId"
  JOIN "Brand" b ON b."id" = p."brandId"
  LEFT JOIN "ProductVariant" v ON v."productId" = p."id"
  LEFT JOIN "Inventory" i ON i."variantId" = v."id"`;

/** The same rule as productStockLevel (./shared.ts), written over the aggregates. */
const STOCK_HAVING: Record<AdminStockLevel, Prisma.Sql> = {
  in: Prisma.sql`HAVING ${STOCK} > 0 AND ${LOW_VARIANTS} = 0`,
  low: Prisma.sql`HAVING ${STOCK} > 0 AND ${LOW_VARIANTS} > 0`,
  out: Prisma.sql`HAVING ${STOCK} = 0`,
};

/** The sort column of each sort key; the output aliases are those of PAGE_COLUMNS. */
const SORT_COLUMNS: Record<ProductListQuery["sort"], Prisma.Sql> = {
  updated: Prisma.sql`p."updatedAt"`,
  name: Prisma.sql`LOWER(p."name")`,
  price: Prisma.sql`"minPrice"`,
  stock: Prisma.sql`"stock"`,
};

const PAGE_COLUMNS = Prisma.sql`p."id" AS "id", ${MIN_PRICE} AS "minPrice", ${MAX_PRICE} AS "maxPrice",
  ${STOCK} AS "stock", ${LOW_VARIANTS} AS "lowVariants", COUNT(v."id") AS "variantCount"`;

const LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;

/** The search text as a LIKE pattern that matches it anywhere, its wildcards taken literally. */
function containsPattern(text: string): string {
  return `%${text.toLowerCase().replace(LIKE_SPECIAL_CHARACTERS, (character) => `\\${character}`)}%`;
}

function whereClause({ q, filters }: ProductListQuery): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filters.status) conditions.push(Prisma.sql`p."status" = ${filters.status}`);
  if (filters.category) conditions.push(Prisma.sql`c."slug" = ${filters.category}`);
  if (filters.brand) conditions.push(Prisma.sql`b."slug" = ${filters.brand}`);
  if (q) {
    const pattern = containsPattern(q);
    conditions.push(Prisma.sql`(LOWER(p."name") LIKE ${pattern} ESCAPE '\\'
      OR LOWER(p."slug") LIKE ${pattern} ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM "ProductVariant" sv
        WHERE sv."productId" = p."id" AND LOWER(sv."sku") LIKE ${pattern} ESCAPE '\\'))`);
  }
  return conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}` : Prisma.empty;
}

interface PageRow {
  id: string;
  minPrice: number | bigint;
  maxPrice: number | bigint;
  stock: number | bigint;
  lowVariants: number | bigint;
  variantCount: number | bigint;
}

const rowDetailsSelect = {
  id: true,
  slug: true,
  name: true,
  status: true,
  updatedAt: true,
  category: { select: { name: true } },
  brand: { select: { name: true } },
  // The variant whose colour the store's card shows first: the default, else the first one.
  variants: { orderBy: [{ isDefault: "desc" }, { position: "asc" }, { id: "asc" }], take: 1, select: { colorKey: true } },
  images: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { url: true, colorKey: true } },
} satisfies Prisma.ProductSelect;

type RowDetails = Prisma.ProductGetPayload<{ select: typeof rowDetailsSelect }>;

/** The rendered hero of the card's colour, else that colour's first picture, else the first picture. */
function thumbnailOf(details: RowDetails): string | null {
  const colorKey = details.variants[0]?.colorKey;
  if (!colorKey) return details.images[0]?.url ?? null;
  const heroUrl = productImagePath(details.slug, colorKey, "hero");
  const ofColor = details.images.filter((image) => image.colorKey === colorKey);
  return (ofColor.find((image) => image.url === heroUrl) ?? ofColor[0] ?? details.images[0])?.url ?? null;
}

function stockLevelOf(row: PageRow): AdminStockLevel {
  if (Number(row.stock) === 0) return "out";
  return Number(row.lowVariants) > 0 ? "low" : "in";
}

function toRow(row: PageRow, details: RowDetails): AdminProductRow {
  return {
    id: details.id,
    slug: details.slug,
    name: details.name,
    status: details.status,
    categoryName: details.category.name,
    brandName: details.brand.name,
    thumbnailUrl: thumbnailOf(details),
    minPrice: Number(row.minPrice),
    maxPrice: Number(row.maxPrice),
    stock: Number(row.stock),
    stockLevel: stockLevelOf(row),
    variantCount: Number(row.variantCount),
    updatedAt: details.updatedAt.toISOString(),
  };
}

async function countMatches(where: Prisma.Sql, having: Prisma.Sql): Promise<number> {
  const [row] = await db.$queryRaw<Array<{ total: number | bigint }>>`SELECT COUNT(*) AS "total"
    FROM (SELECT p."id" ${FROM_PRODUCTS} ${where} GROUP BY p."id" ${having}) AS "matches"`;
  return Number(row?.total ?? 0);
}

/**
 * One page of the product list, any status: searched by name, slug or SKU, filtered by status,
 * category, brand and stock, sorted by the last change, the name, the cheapest price or the stock.
 * Request-time data: render it under <Suspense>.
 */
export async function listAdminProducts(query: ProductListQuery): Promise<AdminListResult<AdminProductRow>> {
  await requireAdmin();
  await io();
  const where = whereClause(query);
  const having = query.filters.stock ? STOCK_HAVING[query.filters.stock] : Prisma.empty;
  const total = await countMatches(where, having);
  const window = pageWindow(total, query.page, query.perPage);
  const direction = Prisma.raw(query.dir === "asc" ? "ASC" : "DESC");

  const pageRows = await db.$queryRaw<PageRow[]>`SELECT ${PAGE_COLUMNS} ${FROM_PRODUCTS} ${where}
    GROUP BY p."id" ${having}
    ORDER BY ${SORT_COLUMNS[query.sort]} ${direction}, LOWER(p."name") ASC, p."id" ASC
    LIMIT ${window.take} OFFSET ${window.skip}`;
  const details = await db.product.findMany({
    where: { id: { in: pageRows.map((row) => row.id) } },
    select: rowDetailsSelect,
  });
  const detailsById = new Map(details.map((entry) => [entry.id, entry]));

  return {
    items: pageRows.flatMap((row) => {
      const entry = detailsById.get(row.id);
      return entry ? [toRow(row, entry)] : [];
    }),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: query.perPage,
  };
}

export interface ProductListFilterOptions {
  /** By slug, the list's URL keeps slugs. */
  categories: AdminOption[];
  brands: AdminOption[];
}

/** The categories and brands the list filters by, in menu order and by name. */
export async function getProductListFilterOptions(): Promise<ProductListFilterOptions> {
  await requireAdmin();
  await io();
  const [categories, brands] = await Promise.all([
    db.productCategory.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { slug: true, name: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);
  return {
    categories: categories.map((category) => ({ value: category.slug, label: category.name })),
    brands: brands.map((brand) => ({ value: brand.slug, label: brand.name })),
  };
}
