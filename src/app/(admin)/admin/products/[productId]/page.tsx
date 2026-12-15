import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductSheetForm } from "@/components/admin/catalog/product-sheet-form";
import {
  ProductSheetHeader,
  ProductSheetSkeleton,
  ProductSheetSummary,
} from "@/components/admin/catalog/product-sheet-header";
import { requirePermission } from "@/lib/auth";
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

/**
 * Reads the session, the product with what the role may change on it, and the form's choices:
 * request data, under Suspense.
 */
async function ProductSheet({ params }: Pick<AdminProductPageProps, "params">) {
  await requirePermission("products.view");
  const { productId } = await params;
  const [sheet, options] = await Promise.all([getAdminProductSheet(productId), getAdminProductFormOptions()]);
  if (!sheet) notFound();
  return (
    <>
      <ProductSheetHeader sheet={sheet} />
      <ProductSheetSummary sheet={sheet} />
      <ProductSheetForm sheet={sheet} options={options} limits={CATALOG_LIMITS} />
    </>
  );
}

/**
 * One product's sheet: its copy, price, variants and stock, merchandising and search fields, its 3D
 * model, and its pictures, rendered from that model here. Any status: drafts and archived products
 * open here too. Every staff member who may see products opens it; what they may change on it is
 * locked group by group (src/server/admin/catalog/sheet-access.ts).
 */
export default function AdminProductPage({ params }: AdminProductPageProps) {
  return (
    <Suspense fallback={<ProductSheetSkeleton />}>
      <ProductSheet params={params} />
    </Suspense>
  );
}
