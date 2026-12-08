import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageTransition } from "@/components/motion/page-transition";
import { ListingBody, ListingSkeleton } from "@/components/shop/listing-body";
import { ListingHero } from "@/components/shop/listing-hero";
import { categoryPictureId } from "@/components/shop/listing-pictures";
import { summarizeListing, titleLines } from "@/components/shop/listing-summary";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";
import { getCategories, getCategoryBySlug } from "@/server/catalog";

const HEADING_ID = "listing-title";
/** Listed when the catalogue is empty: Cache Components needs one entry, and it renders as not found. */
const PLACEHOLDER_SLUG = "headphones";

type CategoryPageProps = PageProps<"/shop/[category]">;

export async function generateStaticParams() {
  const categories = await getCategories();
  const params = categories
    .filter((category) => category.parentSlug === null)
    .map((category) => ({ category: category.slug }));
  return params.length > 0 ? params : [{ category: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const category = await getCategoryBySlug((await params).category);
  if (!category) return { title: "Not found" };
  return {
    title: category.name,
    description: category.description,
    alternates: { canonical: routes.category(category.slug) },
  };
}

async function CategoryContent({ params, searchParams }: CategoryPageProps) {
  const slug = (await params).category;
  const [category, categories] = await Promise.all([getCategoryBySlug(slug), getCategories()]);
  if (!category) notFound();

  const topLevel = categories.filter((entry) => entry.parentSlug === null);
  const position = topLevel.findIndex((entry) => entry.slug === category.slug) + 1;
  const summary = await summarizeListing({ category: category.slug });

  return (
    <>
      <ListingHero
        headingId={HEADING_ID}
        breadcrumbs={[
          { label: "Home", href: routes.home() },
          { label: "Shop", href: routes.shop() },
          { label: category.name },
        ]}
        meta={`Category ${padFigure(position)} / ${padFigure(topLevel.length)}`}
        titleLines={titleLines(category.name)}
        description={category.description}
        facts={summary.facts}
        pictureId={categoryPictureId(category.slug)}
        standIn={summary.standIn}
        orientation="portrait"
      />
      <Suspense fallback={<ListingSkeleton />}>
        <ListingBody
          scope={{ kind: "category", slug: category.slug }}
          searchParams={searchParams}
          fixed={{ category: category.slug }}
        />
      </Suspense>
    </>
  );
}

/** One category: its cover and facts, then its products with the filters in the URL. */
export default function CategoryPage(props: CategoryPageProps) {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <Suspense fallback={<ListingSkeleton />}>
          <CategoryContent {...props} />
        </Suspense>
      </main>
    </PageTransition>
  );
}
