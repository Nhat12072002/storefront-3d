import type { Metadata } from "next";
import { Suspense } from "react";

import { NewProductLink, ProductListSkeleton, ProductListView } from "@/components/admin/catalog/product-list";
import { AdminPageHeader } from "@/components/admin/kit";
import { can } from "@/domain/access/can";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import { PRODUCT_LIST } from "@/lib/validation/admin/catalog";
import { getProductListFilterOptions, listAdminProducts } from "@/server/admin";

export const metadata: Metadata = {
  title: "Products",
};

type AdminProductsPageProps = PageProps<"/admin/products">;

/** Reads the session, the list's URL state, one page of products and the filters' choices: request data, under Suspense. */
async function ProductList({ searchParams }: Pick<AdminProductsPageProps, "searchParams">) {
  const { access } = await requirePermission("products.view");
  const query = PRODUCT_LIST.parse(await searchParams);
  const [result, filterOptions] = await Promise.all([listAdminProducts(query), getProductListFilterOptions()]);
  return (
    <ProductListView query={query} result={result} filterOptions={filterOptions} canCreate={can(access, "products.create")} />
  );
}

/**
 * The header's "New product", for a role that may create products, and nothing for the others: it
 * reads the session, so it streams in after the static header, and it never refuses the page.
 */
async function NewProductAction() {
  const staff = await getCurrentStaff();
  return can(staff?.access ?? null, "products.create") ? <NewProductLink /> : null;
}

/** Every product of the catalogue, drafts and archived ones included: search, filters, sorts and pages, all in the URL. */
export default function AdminProductsPage({ searchParams }: AdminProductsPageProps) {
  return (
    <>
      <AdminPageHeader
        section="products"
        title="Products"
        lead="The whole catalogue, drafts and archived products included. Open one for its sheet."
        actions={
          <Suspense fallback={null}>
            <NewProductAction />
          </Suspense>
        }
      />
      <Suspense fallback={<ProductListSkeleton />}>
        <ProductList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
