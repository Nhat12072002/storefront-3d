import type { Metadata } from "next";
import { cache, Suspense } from "react";

import { NewCategoryButton } from "@/components/admin/catalog/category-actions";
import { CategoryListSkeleton, CategoryListView } from "@/components/admin/catalog/category-list";
import { nextCategoryPosition, parentChoices } from "@/components/admin/catalog/category-tree";
import { AdminPageHeader } from "@/components/admin/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_LIMITS } from "@/lib/validation/admin/catalog";
import { listAdminCategories } from "@/server/admin";

export const metadata: Metadata = {
  title: "Categories",
};

/** One read per request: the header's action and the list share it. */
const readCategories = cache(listAdminCategories);

/** The header's "New category": it offers every category as a parent and starts last in the menu. */
async function NewCategoryAction() {
  await requireAdmin();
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
  await requireAdmin();
  return <CategoryListView rows={await readCategories()} />;
}

/** The categories of the shop in menu order: add, edit, and delete the empty ones. */
export default function AdminCategoriesPage() {
  return (
    <>
      <AdminPageHeader
        section="categories"
        title="Categories"
        lead="How the shop files its products, in the order its menu lists them. A category can be deleted once nothing is filed under it."
        actions={
          <Suspense fallback={<Skeleton aria-hidden="true" className="h-10 w-40" />}>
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
