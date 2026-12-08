import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductRenderClient } from "@/components/three/render/product-render-client";

export const metadata: Metadata = {
  title: "Product render",
  robots: { index: false, follow: false },
};

/**
 * Development-only page that scripts/render-images.ts opens to render one product still
 * (`?input=` carries the descriptor, colour, view and size). No store chrome; 404 in production.
 */
export default function ProductRenderPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <ProductRenderClient />
    </Suspense>
  );
}
