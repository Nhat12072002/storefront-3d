import type { Metadata } from "next";
import { cache, Suspense } from "react";

import { NewCategoryButton } from "@/components/admin/catalog/category-actions";
import { CategoryListSkeleton, CategoryListView } from "@/components/admin/catalog/category-list";
import { nextCategoryPosition, parentChoices } from "@/components/admin/catalog/category-tree";
import { AdminPageHeader } from "@/components/admin/kit";
import { can } from "@/domain/access/can";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import { CATALOG_LIMITS } from "@/lib/validation/admin/catalog";
import { listAdminCategories } from "@/server/admin";

export const metadata: Metadata = {
  title: "Categories",
};

/** One read per request: the header's action and the list share it. */
const readCategories = cache(listAdminCategories);

/**
 * The header's "New category": it offers every category as a parent and starts last in the menu.
 * Only for a role that may change categories; nothing for the others, never a refusal of the page.
 */
async function NewCategoryAction() {
  const staff = await getCurrentStaff();
  if (!can(staff?.access ?? null, "categories.manage")) return null;
  const rows = await readCategories();
  return (
    <NewCategoryButton
      parentOptions={parentChoices(rows, null)}
      nextPosition={nextCategoryPosition(rows, CATALOG_LIMITS.maxPosition)}
      limits={CATALOG_LIMITS}
    />
  );
}

/** Reads the session and the categories with their counts: request data, under Suspense. */
async function CategoryList() {
  const { access } = await requirePermission("categories.view");
  return (
    <CategoryListView
      rows={await readCategories()}
      canManage={can(access, "categories.manage")}
      canViewProducts={can(access, "products.view")}
    />
  );
}

/** The categories of the shop in menu order: add, edit, and delete the empty ones, for a role that may change them. */
export default function AdminCategoriesPage() {
  return (
    <>
      <AdminPageHeader
        section="categories"
        title="Categories"
        lead="How the shop files its products, in the order its menu lists them. A category can be deleted once nothing is filed under it."
        actions={
          <Suspense fallback={null}>
            <NewCategoryAction />
          </Suspense>
        }
      />
      <Suspense fallback={<CategoryListSkeleton />}>
        <CategoryList />
      </Suspense>
    </>
  );
}
