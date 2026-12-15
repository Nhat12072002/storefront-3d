import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageTransition } from "@/components/motion/page-transition";
import { isAnatomyProduct } from "@/components/home/anatomy/anatomy-data";
import { breadcrumbJsonLd, productJsonLd, productMetadata, serializeJsonLd } from "@/components/product/lib/structured-data";
import { ProductTop } from "@/components/product/product-top";
import { AnatomySection } from "@/components/product/sections/anatomy-section";
import { DetailSection } from "@/components/product/sections/detail-section";
import { FaqSection } from "@/components/product/sections/faq-section";
import { HighlightsSection } from "@/components/product/sections/highlights-section";
import { OverviewSection } from "@/components/product/sections/overview-section";
import { RelatedSection } from "@/components/product/sections/related-section";
import { ReviewsSection } from "@/components/product/sections/reviews-section";
import { SpecsSection } from "@/components/product/sections/specs-section";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Section } from "@/components/ui/layout";
import { routes } from "@/config/routes";
import { getAllProductSlugs, getProductBySlug } from "@/server/catalog";
import type { ProductDetailDTO } from "@/types/catalog";

/** Listed when the catalogue is empty: Cache Components needs one entry, and it renders as not found. */
const PLACEHOLDER_SLUG = "sotto-one";

type ProductPageProps = PageProps<"/products/[slug]">;

export async function generateStaticParams() {
  const slugs = await getAllProductSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  return product ? productMetadata(product) : { title: "Not found" };
}

/** Section numbers in reading order, skipping the sections this product has nothing for. */
function sectionNumbers(product: ProductDetailDTO) {
  let next = 0;
  const take = (isShown: boolean) => (isShown ? (next += 1) : 0);
  return {
    overview: take(true),
    highlights: take(product.highlights.length > 0),
    detail: take(true),
    anatomy: take(isAnatomyProduct(product)),
    specs: take(product.specs.length > 0),
    reviews: take(true),
    faq: take(product.faqs.length > 0),
  };
}

async function ProductContent({ params }: Pick<ProductPageProps, "params">) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();
  const numbers = sectionNumbers(product);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd(product)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(product)) }} />
      <Section spacing="none" aria-label={product.name} className="pt-4 pb-section-sm md:pt-6">
        <Container>
          <div className="flex min-h-11 items-center justify-between gap-6 border-b border-line">
            <Breadcrumbs
              items={[
                { label: "Home", href: routes.home() },
                { label: "Shop", href: routes.shop() },
                { label: product.category.name, href: routes.category(product.category.slug) },
                { label: product.name },
              ]}
            />
            <p className="hidden shrink-0 type-label text-fg-muted sm:block">{product.brand.name}</p>
          </div>
          <div className="mt-8 md:mt-12">
            <ProductTop product={product} />
          </div>
        </Container>
      </Section>
      <OverviewSection product={product} index={numbers.overview} figureIndex={2} />
      {numbers.highlights ? <HighlightsSection product={product} index={numbers.highlights} figureIndex={3} /> : null}
      <DetailSection product={product} index={numbers.detail} figureIndex={4} />
      {numbers.anatomy ? <AnatomySection product={product} index={numbers.anatomy} figureIndex={5} /> : null}
      {numbers.specs ? <SpecsSection product={product} index={numbers.specs} /> : null}
      <ReviewsSection product={product} index={numbers.reviews} />
      {numbers.faq ? <FaqSection product={product} index={numbers.faq} /> : null}
      <RelatedSection product={product} />
    </>
  );
}

/**
 * One product: the stage and the buying column, then its story, details, anatomy (over-ear
 * products), specs, reviews and FAQ.
 */
export default function ProductPage({ params }: ProductPageProps) {
  return (
    <PageTransition>
      <Suspense fallback={<div aria-hidden="true" className="min-h-[90svh]" />}>
        <ProductContent params={params} />
      </Suspense>
    </PageTransition>
  );
}
