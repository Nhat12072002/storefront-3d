import { ProductRail } from "@/components/commerce";
import { Section } from "@/components/ui/layout";
import { routes } from "@/config/routes";
import { getRelatedProducts } from "@/server/catalog";
import type { ProductDetailDTO } from "@/types/catalog";

const RELATED_COUNT = 8;

/** Products from the same collections and category, as a rail closing the page. */
export async function RelatedSection({ product }: { product: ProductDetailDTO }) {
  const products = await getRelatedProducts(product.slug, RELATED_COUNT);
  if (products.length === 0) return null;

  return (
    <Section as="div" ground="surface" spacing="compact">
      <ProductRail
        label="More to consider"
        title="Pairs well with"
        products={products}
        ground="stone"
        href={routes.category(product.category.slug)}
        hrefLabel={`All ${product.category.name.toLowerCase()}`}
      />
    </Section>
  );
}
