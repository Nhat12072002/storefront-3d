import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PicturesSection } from "@/components/admin/catalog/product-media";
import { ProductSheetForm } from "@/components/admin/catalog/product-sheet-form";
import {
  ProductSheetHeader,
  ProductSheetSkeleton,
  ProductSheetSummary,
} from "@/components/admin/catalog/product-sheet-header";
import { READ_ONLY_SECTION_START } from "@/components/admin/catalog/sheet-context";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_LIMITS } from "@/lib/validation/admin/catalog";
import { getAdminProductFormOptions, getAdminProductSheet } from "@/server/admin";

type AdminProductPageProps = PageProps<"/admin/products/[productId]">;

/**
 * A fixed title, as the other admin sheets have: a title read from the product would read the URL in
 * generateMetadata, which ties the route's prefetched shell to one link. The page's heading names it.
 */
export const metadata: Metadata = {
  title: "Product",
};

/** Reads the session, the product and the form's choices: request data, under Suspense. */
async function ProductSheet({ params }: Pick<AdminProductPageProps, "params">) {
  await requireAdmin();
  const { productId } = await params;
  const [sheet, options] = await Promise.all([getAdminProductSheet(productId), getAdminProductFormOptions()]);
  if (!sheet) notFound();
  return (
    <>
      <ProductSheetHeader sheet={sheet} />
      <ProductSheetSummary sheet={sheet} />
      <ProductSheetForm sheet={sheet} options={options} limits={CATALOG_LIMITS}>
        <PicturesSection index={READ_ONLY_SECTION_START} images={sheet.images} />
      </ProductSheetForm>
    </>
  );
}

/**
 * One product's sheet: its copy, price, variants and stock, merchandising and search fields and its
 * 3D model, with its pictures for reference. Any status: drafts and archived products open here too.
 */
export default function AdminProductPage({ params }: AdminProductPageProps) {
  return (
    <Suspense fallback={<ProductSheetSkeleton />}>
      <ProductSheet params={params} />
    </Suspense>
  );
}
