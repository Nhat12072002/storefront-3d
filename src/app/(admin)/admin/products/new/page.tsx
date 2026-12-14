import type { Metadata } from "next";
import { Suspense } from "react";

import { NewProductForm } from "@/components/admin/catalog/new-product-form";
import { AdminPageHeader } from "@/components/admin/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth";
import { CATALOG_LIMITS } from "@/lib/validation/admin/catalog";
import { getAdminProductFormOptions } from "@/server/admin";

export const metadata: Metadata = {
  title: "New product",
};

/** Reads the session and the form's choices (brands, categories, colours, families): request data, under Suspense. */
async function NewProduct() {
  await requirePermission("products.create");
  const options = await getAdminProductFormOptions();
  return <NewProductForm options={options} limits={CATALOG_LIMITS} />;
}

const SKELETON_SECTIONS = 3;

/** The three sections' rules and fields while the choices load. */
function NewProductSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-10">
      <span className="sr-only">Loading the form</span>
      {Array.from({ length: SKELETON_SECTIONS }, (_, index) => (
        <div key={index} aria-hidden="true" className="grid gap-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8">
          <Skeleton className="h-6 w-40 xl:col-span-4" />
          <div className="flex flex-col gap-6 xl:col-span-8">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A new product, created as a draft with one variant and a 3D model; its sheet opens next. */
export default function AdminNewProductPage() {
  return (
    <>
      <AdminPageHeader
        section="products"
        crumbs={[{ label: "New product" }]}
        title="New product"
        lead="Start with what it needs to exist. It is saved as a draft and its sheet opens, where you write its page and publish it."
      />
      <Suspense fallback={<NewProductSkeleton />}>
        <NewProduct />
      </Suspense>
    </>
  );
}
