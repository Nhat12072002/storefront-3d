import "server-only";

import { io } from "next/cache";

import { formatCountNoun } from "@/components/admin/kit/format";
import { categoryPictureId, relatedCollectionSlug } from "@/components/shop/listing-pictures";
import { rollUpCategoryCounts } from "@/domain/catalog/categories";
import type { Prisma } from "@/generated/prisma/client";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { DUPLICATE_CATEGORY_SLUG_MESSAGE, type CategoryInput } from "@/lib/validation/admin/catalog";
import { isValidEntityId } from "@/lib/validation/review";
import { beginRead } from "@/server/admin/access/read-guard";
import { VISIBLE_PRODUCT_WHERE } from "@/server/catalog/selects";
import { lockRowsForUpdate } from "@/server/db/dialect";
import { fail, ok, type ActionResult } from "@/types/action";

import {
  categoryWriteTags,
  isUniqueConstraintViolation,
  refuseFields,
  TRANSACTION_OPTIONS,
  type FieldErrors,
} from "./shared";
import type { AdminCategoryRow, CatalogWrite } from "./types";

const CATEGORY_MISSING_MESSAGE = "This category no longer exists. Reload the page to see the list as it is.";
const PRODUCT_NOUN = { one: "product", other: "products" };
const SUB_CATEGORY_NOUN = { one: "sub-category", other: "sub-categories" };

/**
 * Every category in the store's order (position, then name), with what it holds: the products filed
 * under it in any status, which decide whether it can be deleted, and the products on sale the store
 * counts for it, its sub-categories' included, which decide whether the menu lists it. Needs
 * categories.view.
 */
export async function listAdminCategories(): Promise<AdminCategoryRow[]> {
  await beginRead("categories.view");
  const [categories, onSale] = await Promise.all([
    db.productCategory.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        imageUrl: true,
        position: true,
        parentId: true,
        updatedAt: true,
        parent: { select: { name: true } },
        _count: { select: { products: true, children: true } },
      },
    }),
    db.product.groupBy({ by: ["categoryId"], where: VISIBLE_PRODUCT_WHERE, _count: { _all: true } }),
  ]);

  const slugById = new Map(categories.map((category) => [category.id, category.slug]));
  const nodes = categories.map((category) => ({
    slug: category.slug,
    parentSlug: category.parentId === null ? null : (slugById.get(category.parentId) ?? null),
  }));
  const onSaleBySlug = new Map(
    onSale.flatMap((group) => {
      const slug = slugById.get(group.categoryId);
      return slug === undefined ? [] : [[slug, group._count._all] as const];
    }),
  );
  const liveCounts = rollUpCategoryCounts(nodes, onSaleBySlug);

  return categories.map((category) => {
    const liveCount = liveCounts.get(category.slug) ?? 0;
    return {
      id: category.id,
      slug: category.slug,
      name: category.name,
      description: category.description,
      imageUrl: category.imageUrl,
      position: category.position,
      parentId: category.parentId,
      parentName: category.parent?.name ?? null,
      productCount: category._count.products,
      liveCount,
      childCount: category._count.children,
      isInMenu: category.parentId === null && liveCount > 0,
      isArtDirected: categoryPictureId(category.slug) !== null || relatedCollectionSlug(category.slug) !== null,
      updatedAt: category.updatedAt.toISOString(),
    };
  });
}

/** Whether a parent would sit inside the category's own branch: the category itself or one of its descendants. */
function isInOwnBranch(categoryId: string, parentId: string, parentById: ReadonlyMap<string, string | null>): boolean {
  const visited = new Set<string>();
  let current: string | null = parentId;
  while (current !== null && !visited.has(current)) {
    if (current === categoryId) return true;
    visited.add(current);
    current = parentById.get(current) ?? null;
  }
  return false;
}

/** The slug is free or already this category's; the parent exists and keeps the tree a tree. */
async function checkCategory(tx: Prisma.TransactionClient, input: CategoryInput): Promise<FieldErrors> {
  const slugOwner = await tx.productCategory.findUnique({ where: { slug: input.slug }, select: { id: true } });
  const tree = input.parentId === null ? [] : await tx.productCategory.findMany({ select: { id: true, parentId: true } });
  const fieldErrors: FieldErrors = {};
  if (slugOwner && slugOwner.id !== input.categoryId) fieldErrors.slug = [DUPLICATE_CATEGORY_SLUG_MESSAGE];
  if (input.parentId === null) return fieldErrors;
  const parentById = new Map(tree.map((node) => [node.id, node.parentId]));
  if (!parentById.has(input.parentId)) {
    fieldErrors.parentId = ["Choose a parent from the list"];
  } else if (input.categoryId !== null && isInOwnBranch(input.categoryId, input.parentId, parentById)) {
    fieldErrors.parentId = ["Choose a category outside this one's own branch"];
  }
  return fieldErrors;
}

/**
 * Every category, locked until the transaction ends. Saves that file a category under a parent take
 * them all, so they run one after another: two at once (X under Y, and Y under X) would each pass the
 * check on the tree as it was before the other, and together close a loop. The tree is a few dozen
 * rows, and saving a category is rare.
 */
async function lockCategoryTree(tx: Prisma.TransactionClient): Promise<void> {
  const categories = await tx.productCategory.findMany({ select: { id: true } });
  await lockRowsForUpdate(tx, "ProductCategory", categories.map((category) => category.id));
}

/**
 * Add a category (no id) or change one. Every product list carries category names and the menu
 * reads the tree, so the write expires the category and product tags (categoryWriteTags). The checks
 * and the write share a transaction, and one that sets a parent holds the tree (lockCategoryTree).
 */
export async function saveCategory(input: CategoryInput): Promise<ActionResult<CatalogWrite<{ categoryId: string }>>> {
  const auth = await authorize("categories.manage");
  if (!auth.ok) return auth;
  await io();
  const { categoryId, ...fields } = input;
  try {
    return await db.$transaction(async (tx): Promise<ActionResult<CatalogWrite<{ categoryId: string }>>> => {
      if (input.parentId !== null) await lockCategoryTree(tx);
      const fieldErrors = await checkCategory(tx, input);
      if (Object.keys(fieldErrors).length > 0) return refuseFields(fieldErrors);

      if (categoryId === null) {
        const created = await tx.productCategory.create({ data: fields, select: { id: true } });
        return ok({ data: { categoryId: created.id }, expiredTags: categoryWriteTags() }, `${input.name} is added.`);
      }
      const updated = await tx.productCategory.updateMany({ where: { id: categoryId }, data: fields });
      if (updated.count === 0) return fail("NOT_FOUND", CATEGORY_MISSING_MESSAGE);
      return ok({ data: { categoryId }, expiredTags: categoryWriteTags() }, `${input.name} is saved.`);
    }, TRANSACTION_OPTIONS);
  } catch (error) {
    // The slug was taken between the check and the write.
    if (!isUniqueConstraintViolation(error)) throw error;
    return refuseFields({ slug: [DUPLICATE_CATEGORY_SLUG_MESSAGE] });
  }
}

/** Why a category cannot be deleted yet: the delete refusal and the list's explanation say the same. */
export function categoryHoldMessage(name: string, held: { productCount: number; childCount: number }): string {
  const reasons = [
    held.productCount > 0 && `still holds ${formatCountNoun(held.productCount, PRODUCT_NOUN)}`,
    held.childCount > 0 && `has ${formatCountNoun(held.childCount, SUB_CATEGORY_NOUN)}`,
  ].filter((reason) => reason !== false);
  const pronoun = held.productCount + held.childCount === 1 ? "it" : "them";
  return `${name} ${reasons.join(" and ")}. Move ${pronoun} to another category first.`;
}

/**
 * Delete an empty category: no product filed under it, in any status (a product must have a
 * category), and no sub-category (which would otherwise be lifted to the top of the menu unasked).
 * Emptiness is part of the delete itself, so a product filed under it meanwhile keeps it.
 */
export async function deleteCategory(categoryId: string): Promise<ActionResult<CatalogWrite>> {
  const auth = await authorize("categories.manage");
  if (!auth.ok) return auth;
  if (!isValidEntityId(categoryId)) return fail("NOT_FOUND", CATEGORY_MISSING_MESSAGE);
  await io();
  const category = await db.productCategory.findUnique({
    where: { id: categoryId },
    select: { name: true, _count: { select: { products: true, children: true } } },
  });
  if (!category) return fail("NOT_FOUND", CATEGORY_MISSING_MESSAGE);
  const held = { productCount: category._count.products, childCount: category._count.children };
  if (held.productCount > 0 || held.childCount > 0) return fail("CONFLICT", categoryHoldMessage(category.name, held));

  const deleted = await db.productCategory.deleteMany({
    where: { id: categoryId, products: { none: {} }, children: { none: {} } },
  });
  if (deleted.count === 0) {
    return fail("CONFLICT", `${category.name} changed while you were deciding. Reload the page to see what it holds.`);
  }
  return ok({ data: undefined, expiredTags: categoryWriteTags() }, `${category.name} is deleted.`);
}
